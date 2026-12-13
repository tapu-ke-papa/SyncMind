import type { GitHubCommitSummary } from '../../../types/api';
import { hasActualSourcePatch, sortCommitsNewestFirst } from './githubHelpers';

export interface ContributorSampleStat {
  author: string;
  commitCount: number;
  sharePercent: number;
  latestTimestamp: string | null;
  latestMessage: string;
}

export interface DailyCommitBucket {
  dateKey: string;
  count: number;
}

export interface CalculatedRepositoryInsights {
  totalReturned: number;
  stampedCommitsCount: number;
  commitsWithPatchCount: number;
  commitsWithFilesCount: number;
  latestCommit: GitHubCommitSummary | null;
  earliestTimestamp: string | null;
  latestTimestamp: string | null;
  windowSpanHours: number | null;
  contributors: ContributorSampleStat[];
  dailyBuckets: DailyCommitBucket[];
}

/** Calculate verifiable metrics strictly from the returned commit array without fabricating totals. */
export function calculateRepositoryInsights(
  commits: GitHubCommitSummary[],
): CalculatedRepositoryInsights {
  const totalReturned = commits.length;
  if (totalReturned === 0) {
    return {
      totalReturned: 0,
      stampedCommitsCount: 0,
      commitsWithPatchCount: 0,
      commitsWithFilesCount: 0,
      latestCommit: null,
      earliestTimestamp: null,
      latestTimestamp: null,
      windowSpanHours: null,
      contributors: [],
      dailyBuckets: [],
    };
  }

  const ordered = sortCommitsNewestFirst(commits);
  const latestCommit = ordered[0] ?? null;

  let commitsWithPatchCount = 0;
  let commitsWithFilesCount = 0;
  const validTimestamps: Array<{ iso: string; ms: number }> = [];
  const dayCounts = new Map<string, number>();
  const authorMap = new Map<
    string,
    { count: number; latestMs: number; latestTimestamp: string | null; latestMessage: string }
  >();

  for (const commit of ordered) {
    if (hasActualSourcePatch(commit.diff_summary)) {
      commitsWithPatchCount += 1;
    }
    if (commit.files_changed.length > 0) {
      commitsWithFilesCount += 1;
    }

    const authorName = commit.author.trim() || 'Unknown author';
    const headline = commit.message.split('\n')[0] || 'Commit message unavailable';
    const parsedMs = commit.timestamp ? Date.parse(commit.timestamp) : Number.NaN;
    const isValidTime = !Number.isNaN(parsedMs);

    if (isValidTime && commit.timestamp) {
      validTimestamps.push({ iso: commit.timestamp, ms: parsedMs });
      const dateKey = new Date(parsedMs).toISOString().slice(0, 10);
      dayCounts.set(dateKey, (dayCounts.get(dateKey) ?? 0) + 1);
    }

    const existing = authorMap.get(authorName);
    if (!existing) {
      authorMap.set(authorName, {
        count: 1,
        latestMs: isValidTime ? parsedMs : -1,
        latestTimestamp: isValidTime ? commit.timestamp : null,
        latestMessage: headline,
      });
    } else {
      existing.count += 1;
      if (isValidTime && parsedMs > existing.latestMs) {
        existing.latestMs = parsedMs;
        existing.latestTimestamp = commit.timestamp;
        existing.latestMessage = headline;
      }
    }
  }

  validTimestamps.sort((a, b) => a.ms - b.ms);
  const earliest = validTimestamps[0] ?? null;
  const newest = validTimestamps[validTimestamps.length - 1] ?? null;
  const windowSpanHours =
    earliest && newest && validTimestamps.length >= 2
      ? Math.max(0, Math.round(((newest.ms - earliest.ms) / 3600000) * 10) / 10)
      : null;

  const contributors: ContributorSampleStat[] = Array.from(authorMap.entries())
    .map(([author, stats]) => ({
      author,
      commitCount: stats.count,
      sharePercent: Math.round((stats.count / totalReturned) * 100),
      latestTimestamp: stats.latestTimestamp,
      latestMessage: stats.latestMessage,
    }))
    .sort((a, b) => b.commitCount - a.commitCount || a.author.localeCompare(b.author));

  const dailyBuckets: DailyCommitBucket[] = Array.from(dayCounts.entries())
    .sort(([dayA], [dayB]) => dayB.localeCompare(dayA))
    .map(([dateKey, count]) => ({ dateKey, count }));

  return {
    totalReturned,
    stampedCommitsCount: validTimestamps.length,
    commitsWithPatchCount,
    commitsWithFilesCount,
    latestCommit,
    earliestTimestamp: earliest?.iso ?? null,
    latestTimestamp: newest?.iso ?? null,
    windowSpanHours,
    contributors,
    dailyBuckets,
  };
}
