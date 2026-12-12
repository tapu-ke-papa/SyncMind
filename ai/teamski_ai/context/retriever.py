"""Shared project context chunking, retrieval (RAG), and prompt formatting."""

from collections import Counter
import math
import re

from teamski_ai.schemas import ChatMessage, ContextCitation, ProjectContext

_STOPWORDS = {
    "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "has", "have",
    "how", "in", "is", "it", "of", "on", "or", "our", "that", "the", "this", "to",
    "was", "we", "what", "which", "with", "you", "your",
}


def _tokenize(text: str) -> list[str]:
    tokens = re.findall(r"[a-zA-Z0-9_/-]{2,}", text.lower())
    return [tok for tok in tokens if tok not in _STOPWORDS]


class ContextRetriever:
    """Indexes shared project knowledge and retrieves top-k relevant snippets."""

    def build_chunks(self, context: ProjectContext) -> list[tuple[str, str]]:
        """Flatten all project sources into (source_type, text) chunks."""
        chunks: list[tuple[str, str]] = []

        if context.description:
            chunks.append(("project_description", f"{context.project_name}: {context.description}"))
        if context.architecture_notes:
            chunks.append(("architecture", context.architecture_notes))

        for req in context.requirements:
            chunks.append(("requirement", req))

        for task in context.tasks:
            assignee = f" | assignee={task.assignee}" if task.assignee else ""
            chunks.append(
                (
                    "task",
                    f"[{task.status}] ({task.role}, priority={task.priority}{assignee}) "
                    f"{task.title}: {task.description}",
                )
            )

        for msg in context.discussions:
            speaker = "Teamski AI" if msg.is_ai else f"{msg.author} ({msg.role})"
            chunks.append(("discussion", f"[#{msg.channel_id}] {speaker}: {msg.content}"))

        gh = context.github_activity
        for commit in gh.commits:
            files = ", ".join(commit.files_changed) if commit.files_changed else "n/a"
            diff_note = f" | diff: {commit.diff_summary}" if commit.diff_summary else ""
            chunks.append(
                (
                    "github_commit",
                    f"Commit {commit.sha[:7]} by {commit.author}: {commit.message} "
                    f"(files: {files}){diff_note}",
                )
            )

        for pr in gh.pull_requests:
            files = ", ".join(pr.files_changed) if pr.files_changed else "n/a"
            chunks.append(
                (
                    "github_pr",
                    f"PR #{pr.number} [{pr.state}] by {pr.author}: {pr.title} — "
                    f"{pr.description} (files: {files})",
                )
            )

        for issue in gh.issues:
            labels = ", ".join(issue.labels) if issue.labels else "none"
            chunks.append(
                (
                    "github_issue",
                    f"Issue #{issue.number} [{issue.state}] (labels: {labels}): "
                    f"{issue.title} — {issue.body}",
                )
            )

        return chunks

    def retrieve(
        self,
        query: str,
        context: ProjectContext,
        *,
        top_k: int = 8,
    ) -> list[ContextCitation]:
        """Rank chunks by TF-IDF/BM25-style relevance to query and return top-k citations."""
        chunks = self.build_chunks(context)
        if not chunks:
            return []

        query_tokens = _tokenize(query)
        if not query_tokens:
            return [
                ContextCitation(source_type=src, snippet=text, score=1.0)
                for src, text in chunks[:top_k]
            ]

        doc_tokens = [_tokenize(text) for _, text in chunks]
        doc_count = len(chunks)
        df: Counter[str] = Counter()
        for toks in doc_tokens:
            df.update(set(toks))

        avg_len = sum(len(t) for t in doc_tokens) / max(1, doc_count)
        scored: list[tuple[float, str, str]] = []

        for (src, text), toks in zip(chunks, doc_tokens):
            tf = Counter(toks)
            doc_len = max(1, len(toks))
            score = 0.0
            for q in query_tokens:
                if q not in tf:
                    continue
                idf = math.log(1.0 + (doc_count - df[q] + 0.5) / (df[q] + 0.5))
                freq = tf[q]
                k1, b = 1.5, 0.75
                tf_norm = (freq * (k1 + 1.0)) / (freq + k1 * (1.0 - b + b * (doc_len / avg_len)))
                score += idf * tf_norm

            # Slight boost for architecture & requirements on general queries
            if src in ("architecture", "project_description") and score > 0:
                score *= 1.15
            scored.append((round(score, 4), src, text))

        scored.sort(key=lambda item: item[0], reverse=True)
        positive = [item for item in scored if item[0] > 0]
        selected = positive[:top_k] if positive else scored[: min(top_k, len(scored))]

        return [
            ContextCitation(source_type=src, snippet=text, score=score)
            for score, src, text in selected
        ]

    @staticmethod
    def format_overview(context: ProjectContext) -> str:
        parts = [f"Project: {context.project_name} (id={context.project_id})"]
        if context.description:
            parts.append(f"Description: {context.description}")
        if context.architecture_notes:
            parts.append(f"Architecture: {context.architecture_notes}")
        return "\n".join(parts)

    @staticmethod
    def format_requirements(context: ProjectContext) -> str:
        if not context.requirements:
            return "- No explicit requirements recorded yet."
        return "\n".join(f"- {req}" for req in context.requirements)

    @staticmethod
    def format_tasks(context: ProjectContext) -> str:
        if not context.tasks:
            return "- No tasks created yet."
        lines = []
        for task in context.tasks:
            assignee = f", assignee={task.assignee}" if task.assignee else ""
            lines.append(
                f"- [{task.status}] ({task.role}, priority={task.priority}{assignee}) "
                f"{task.title}: {task.description}"
            )
        return "\n".join(lines)

    @staticmethod
    def format_discussions(messages: list[ChatMessage], limit: int = 20) -> str:
        if not messages:
            return "No team discussions yet."
        recent = messages[-limit:]
        lines = []
        for msg in recent:
            speaker = "Teamski AI" if msg.is_ai else f"{msg.author} ({msg.role})"
            lines.append(f"[#{msg.channel_id}] {speaker}: {msg.content}")
        return "\n".join(lines)

    @staticmethod
    def format_github(context: ProjectContext) -> str:
        gh = context.github_activity
        lines: list[str] = []
        if gh.repo_name:
            lines.append(f"Repository: {gh.repo_name}")
        for commit in gh.commits[-10:]:
            files = ", ".join(commit.files_changed) if commit.files_changed else "n/a"
            lines.append(f"- Commit {commit.sha[:7]} ({commit.author}): {commit.message} [files: {files}]")
            if commit.diff_summary:
                lines.append(f"  Diff summary: {commit.diff_summary}")
        for pr in gh.pull_requests[-10:]:
            lines.append(f"- PR #{pr.number} [{pr.state}] ({pr.author}): {pr.title} — {pr.description}")
            if pr.diff_summary:
                lines.append(f"  Diff summary: {pr.diff_summary}")
        for issue in gh.issues[-10:]:
            lines.append(f"- Issue #{issue.number} [{issue.state}]: {issue.title} — {issue.body}")
        return "\n".join(lines) if lines else "No GitHub activity recorded yet."
