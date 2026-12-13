import { useCallback, useEffect, useRef, useState } from 'react';
import type { GitHubActivityResponse, GitHubRepositoryResponse } from '../../../types/api';
import { getErrorMessage } from '../../../utils/errorParser';
import { githubService } from '../services/githubService';

export interface UseProjectGitHubResult {
  repo: GitHubRepositoryResponse | null;
  repoLoading: boolean;
  repoError: string | null;
  activity: GitHubActivityResponse | null;
  activityLoading: boolean;
  activityError: string | null;
  refresh: () => void;
  retryRepo: () => void;
  retryActivity: () => void;
}

export function useProjectGitHub(
  projectId: number | null,
  limit = 10,
  hasRepoUrl = true,
  includeActivity = true,
): UseProjectGitHubResult {
  const [repo, setRepo] = useState<GitHubRepositoryResponse | null>(null);
  const [repoLoading, setRepoLoading] = useState(false);
  const [repoError, setRepoError] = useState<string | null>(null);

  const [activity, setActivity] = useState<GitHubActivityResponse | null>(null);
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityError, setActivityError] = useState<string | null>(null);

  const [refreshTick, setRefreshTick] = useState(0);
  const repoSeqRef = useRef(0);
  const activitySeqRef = useRef(0);

  const fetchRepo = useCallback(async (id: number) => {
    const seq = ++repoSeqRef.current;
    setRepoLoading(true);
    setRepoError(null);
    try {
      const data = await githubService.getProjectGitHubInfo(id);
      if (repoSeqRef.current !== seq) return;
      setRepo(data);
    } catch (err) {
      if (repoSeqRef.current !== seq) return;
      setRepo(null);
      setRepoError(getErrorMessage(err));
    } finally {
      if (repoSeqRef.current === seq) {
        setRepoLoading(false);
      }
    }
  }, []);

  const fetchActivity = useCallback(async (id: number, targetLimit: number) => {
    const seq = ++activitySeqRef.current;
    setActivityLoading(true);
    setActivityError(null);
    try {
      const data = await githubService.getProjectGitHubActivity(id, targetLimit);
      if (activitySeqRef.current !== seq) return;
      setActivity(data);
    } catch (err) {
      if (activitySeqRef.current !== seq) return;
      setActivity(null);
      setActivityError(getErrorMessage(err));
    } finally {
      if (activitySeqRef.current === seq) {
        setActivityLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!projectId || !hasRepoUrl) {
      repoSeqRef.current += 1;
      activitySeqRef.current += 1;
      setRepo(null);
      setRepoError(null);
      setRepoLoading(false);
      setActivity(null);
      setActivityError(null);
      setActivityLoading(false);
      return;
    }

    void fetchRepo(projectId);
    if (includeActivity) {
      void fetchActivity(projectId, limit);
    } else {
      activitySeqRef.current += 1;
      setActivity(null);
      setActivityError(null);
      setActivityLoading(false);
    }
  }, [projectId, limit, hasRepoUrl, includeActivity, refreshTick, fetchRepo, fetchActivity]);

  const refresh = useCallback(() => {
    setRefreshTick((prev) => prev + 1);
  }, []);

  const retryRepo = useCallback(() => {
    if (!projectId || !hasRepoUrl) return;
    void fetchRepo(projectId);
  }, [projectId, hasRepoUrl, fetchRepo]);

  const retryActivity = useCallback(() => {
    if (!projectId || !hasRepoUrl) return;
    void fetchActivity(projectId, limit);
  }, [projectId, hasRepoUrl, limit, fetchActivity]);

  return {
    repo,
    repoLoading,
    repoError,
    activity,
    activityLoading,
    activityError,
    refresh,
    retryRepo,
    retryActivity,
  };
}
