import {
  LOCAL_EXECUTION_HOST_ID,
  normalizeExecutionHostId,
  type ExecutionHostId
} from '../../shared/execution-host/execution-host'
import type { RepoKind } from '../../shared/repository/repo-types'

export type JavaNavigationWorkspaceRemovedEvent = {
  hostId?: ExecutionHostId | string | null
  repoId?: string
  repoPath?: string
  repoKind?: RepoKind
  repoRemoved?: boolean
  worktreeIds?: string[]
  paths?: string[]
}

export function isLocalJavaNavigationRemovalHost(
  hostId: ExecutionHostId | string | null | undefined
): boolean {
  // Legacy local removal events omit hostId; explicit non-local or malformed hosts never own local sessions.
  if (hostId === undefined || hostId === null) {
    return true
  }
  return normalizeExecutionHostId(hostId) === LOCAL_EXECUTION_HOST_ID
}

type JavaNavigationWorkspaceRemovalListener = (
  event: JavaNavigationWorkspaceRemovedEvent
) => Promise<void> | void

const listeners = new Set<JavaNavigationWorkspaceRemovalListener>()

export function onJavaNavigationWorkspaceRemoved(
  listener: JavaNavigationWorkspaceRemovalListener
): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export async function notifyJavaNavigationWorkspaceRemoved(
  event: JavaNavigationWorkspaceRemovedEvent
): Promise<void> {
  const pending: Promise<void>[] = []
  for (const listener of listeners) {
    try {
      pending.push(Promise.resolve(listener(event)))
    } catch (error) {
      console.warn('[java-navigation] workspace removal listener failed', error)
    }
  }
  const results = await Promise.allSettled(pending)
  for (const result of results) {
    if (result.status === 'rejected') {
      console.warn('[java-navigation] workspace removal cleanup failed', result.reason)
    }
  }
}
