import path from 'node:path'
import { splitWorktreeIdForFilesystem } from '../../shared/worktree/id'
import type { JavaNavigationAuthorizationStore } from './java-navigation-authorization-store'
import type { JavaNavigationSessionPool } from './java-navigation-session-pool'
import {
  canonicalizeExistingDirectory,
  comparableLocalPath,
  isLinkedGitWorktreeOfRepo,
  isRegisteredLocalProjectRoot,
  type JavaNavigationWorkspaceCatalog
} from './java-navigation-workspace'
import {
  isLocalJavaNavigationRemovalHost,
  type JavaNavigationWorkspaceRemovedEvent
} from './java-navigation-workspace-lifecycle'

export type JavaNavigationWorkspaceRemovalDeps = {
  authorizations: Pick<JavaNavigationAuthorizationStore, 'listAuthorizedRoots' | 'removeAuthorized'>
  pool: Pick<JavaNavigationSessionPool, 'matchingCanonicalRoots' | 'stopMatching'>
  workspaces: JavaNavigationWorkspaceCatalog
}

function canonicalRemovalRoot(value: string): string {
  return canonicalizeExistingDirectory(value) ?? path.resolve(value)
}

function collectRemovalRoots(
  event: JavaNavigationWorkspaceRemovedEvent,
  deps: JavaNavigationWorkspaceRemovalDeps
): string[] {
  const roots = new Set<string>()
  const add = (value: string | undefined): void => {
    if (value) {
      roots.add(canonicalRemovalRoot(value))
    }
  }
  for (const item of event.paths ?? []) {
    add(item)
  }
  add(event.repoPath)
  for (const worktreeId of event.worktreeIds ?? []) {
    const parsed = splitWorktreeIdForFilesystem(worktreeId)
    if (parsed) {
      add(parsed.worktreePath)
    }
  }
  for (const root of deps.pool.matchingCanonicalRoots(event)) {
    add(root)
  }
  if (event.repoRemoved && event.repoPath && event.repoKind !== 'folder') {
    const repoRoot = canonicalRemovalRoot(event.repoPath)
    for (const authorizedRoot of deps.authorizations.listAuthorizedRoots()) {
      const canonicalAuthorized = canonicalRemovalRoot(authorizedRoot)
      if (comparableLocalPath(canonicalAuthorized) === comparableLocalPath(repoRoot)) {
        roots.add(canonicalAuthorized)
        continue
      }
      if (
        isLinkedGitWorktreeOfRepo(repoRoot, canonicalAuthorized) &&
        !isRegisteredLocalProjectRoot(deps.workspaces, canonicalAuthorized)
      ) {
        roots.add(canonicalAuthorized)
      }
    }
  }
  return [...roots]
}

export async function applyJavaNavigationWorkspaceRemoval(
  event: JavaNavigationWorkspaceRemovedEvent,
  deps: JavaNavigationWorkspaceRemovalDeps
): Promise<void> {
  if (!isLocalJavaNavigationRemovalHost(event.hostId)) {
    return
  }
  const roots = collectRemovalRoots(event, deps)
  let authorizationError: unknown
  try {
    deps.authorizations.removeAuthorized(roots)
  } catch (error) {
    authorizationError = error
  }
  await deps.pool.stopMatching(event)
  if (authorizationError) {
    throw authorizationError
  }
}
