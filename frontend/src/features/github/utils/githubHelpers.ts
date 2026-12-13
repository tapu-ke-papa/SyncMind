import type { GitHubCommitSummary } from '../../../types/api';

/** Validate an external HTTP/HTTPS URL before binding it to an anchor href. */
export function toSafeExternalUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().replace(/\/$/, '');
    }
    return null;
  } catch {
    return null;
  }
}

/** Derive repository owner from `owner/repo` full_name or public github.com URL. */
export function extractRepoOwner(
  fullName?: string | null,
  htmlUrl?: string | null,
): string | null {
  if (fullName) {
    const [owner] = fullName.split('/').map((part) => part.trim());
    if (owner) return owner;
  }
  const safeUrl = toSafeExternalUrl(htmlUrl);
  if (safeUrl) {
    try {
      const segments = new URL(safeUrl).pathname.split('/').filter(Boolean);
      if (segments.length >= 2) {
        return segments[0];
      }
    } catch {
      return null;
    }
  }
  return null;
}

export function buildGitHubCommitUrl(
  repoHtmlUrl: string | null | undefined,
  sha: string | null | undefined,
): string | null {
  const safeBase = toSafeExternalUrl(repoHtmlUrl);
  const cleanSha = sha?.trim();
  if (!safeBase || !cleanSha) return null;
  return `${safeBase}/commit/${encodeURIComponent(cleanSha)}`;
}

export function buildGitHubPullUrl(
  repoHtmlUrl: string | null | undefined,
  pullNumber: number,
): string | null {
  const safeBase = toSafeExternalUrl(repoHtmlUrl);
  if (!safeBase || !Number.isInteger(pullNumber) || pullNumber <= 0) return null;
  return `${safeBase}/pull/${pullNumber}`;
}

export function buildGitHubIssueUrl(
  repoHtmlUrl: string | null | undefined,
  issueNumber: number,
): string | null {
  const safeBase = toSafeExternalUrl(repoHtmlUrl);
  if (!safeBase || !Number.isInteger(issueNumber) || issueNumber <= 0) return null;
  return `${safeBase}/issues/${issueNumber}`;
}

/** Sort commits newest-first when valid timestamps exist, preserving original order otherwise. */
export function sortCommitsNewestFirst(commits: GitHubCommitSummary[]): GitHubCommitSummary[] {
  return commits
    .map((commit, index) => ({
      commit,
      index,
      ms: commit.timestamp ? Date.parse(commit.timestamp) : Number.NaN,
    }))
    .sort((a, b) => {
      const aValid = !Number.isNaN(a.ms);
      const bValid = !Number.isNaN(b.ms);
      if (aValid && bValid && b.ms !== a.ms) {
        return b.ms - a.ms;
      }
      if (aValid !== bValid) {
        return aValid ? -1 : 1;
      }
      return a.index - b.index;
    })
    .map((entry) => entry.commit);
}

/** Return true only when diff_summary contains actual source patch hunk markers rather than binary/redacted notes. */
export function hasActualSourcePatch(diffSummary: string | null | undefined): boolean {
  if (!diffSummary) return false;
  const trimmed = diffSummary.trim();
  if (!trimmed) return false;
  return /^(diff --git|@@ |\+\+\+ |--- )/m.test(trimmed);
}

