"""Shared multi-user channel conversation memory and project context store."""

from collections import defaultdict
import json
from pathlib import Path

from teamski_ai.schemas import ChatMessage, ProjectContext


class SharedMemoryStore:
    """Stores shared project context and channel message history across teammates."""

    def __init__(self, max_history: int = 20, storage_path: Path | None = None) -> None:
        self.max_history = max_history
        self.storage_path = storage_path
        self._contexts: dict[str, ProjectContext] = {}
        self._channels: dict[tuple[str, str], list[ChatMessage]] = defaultdict(list)
        if self.storage_path and self.storage_path.exists():
            self._load()

    def set_context(self, context: ProjectContext) -> None:
        """Store or update the shared ProjectContext for a project."""
        self._contexts[context.project_id] = context
        for msg in context.discussions:
            key = (context.project_id, msg.channel_id)
            existing_contents = {(m.author, m.content) for m in self._channels[key]}
            if (msg.author, msg.content) not in existing_contents:
                self._channels[key].append(msg)
                self._trim_channel(key)
        self._save()

    def get_context(self, project_id: str) -> ProjectContext | None:
        """Retrieve stored ProjectContext if available."""
        return self._contexts.get(project_id)

    def add_message(self, project_id: str, message: ChatMessage) -> None:
        """Append a teammate or AI message to a shared channel."""
        key = (project_id, message.channel_id)
        self._channels[key].append(message)
        self._trim_channel(key)
        self._save()

    def get_channel_history(self, project_id: str, channel_id: str) -> list[ChatMessage]:
        """Return recent messages in a shared team channel."""
        return list(self._channels.get((project_id, channel_id), []))

    def merge_context(self, project_id: str, channel_id: str, incoming: ProjectContext | None) -> ProjectContext:
        """Return an effective ProjectContext combining stored state, incoming payload, and channel memory."""
        base = incoming or self._contexts.get(project_id) or ProjectContext(project_id=project_id)
        if incoming is not None:
            self.set_context(incoming)

        channel_msgs = self.get_channel_history(project_id, channel_id)
        if not channel_msgs:
            return base

        seen = {(m.author, m.content) for m in base.discussions}
        merged_discussions = list(base.discussions)
        for msg in channel_msgs:
            if (msg.author, msg.content) not in seen:
                merged_discussions.append(msg)
                seen.add((msg.author, msg.content))

        return base.model_copy(update={"discussions": merged_discussions})

    def clear_project(self, project_id: str) -> None:
        """Clear stored context and channel messages for a project."""
        self._contexts.pop(project_id, None)
        keys_to_delete = [key for key in self._channels if key[0] == project_id]
        for key in keys_to_delete:
            del self._channels[key]
        self._save()

    def _trim_channel(self, key: tuple[str, str]) -> None:
        if len(self._channels[key]) > self.max_history:
            self._channels[key] = self._channels[key][-self.max_history :]

    def _save(self) -> None:
        if not self.storage_path:
            return
        self.storage_path.parent.mkdir(parents=True, exist_ok=True)
        payload = {
            "contexts": {pid: ctx.model_dump(mode="json") for pid, ctx in self._contexts.items()},
            "channels": {
                f"{pid}::{cid}": [m.model_dump(mode="json") for m in msgs]
                for (pid, cid), msgs in self._channels.items()
            },
        }
        self.storage_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")

    def _load(self) -> None:
        if not self.storage_path or not self.storage_path.exists():
            return
        data = json.loads(self.storage_path.read_text(encoding="utf-8"))
        for pid, ctx_raw in data.get("contexts", {}).items():
            self._contexts[pid] = ProjectContext.model_validate(ctx_raw)
        for key_str, msgs_raw in data.get("channels", {}).items():
            pid, cid = key_str.split("::", 1)
            self._channels[(pid, cid)] = [ChatMessage.model_validate(m) for m in msgs_raw]
