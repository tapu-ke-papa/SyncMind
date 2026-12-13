import { useContext } from 'react';
import { WorkspaceContext, type WorkspaceContextValue } from '../context/workspaceContextValue';

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used within a WorkspaceProvider.');
  }
  return ctx;
}
