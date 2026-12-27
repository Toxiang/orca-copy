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

async function canonicalRemovalRoot(value: string): Promise<string> {
  return (await canonicalizeExistingDirectory(value)) ?? path.resolve(value)
}

async function collectRemovalRoots(
  event: JavaNavigationWorkspaceRemovedEvent,
  deps: JavaNavigationWorkspaceRemovalDeps
): Promise<string[]> {
  const roots = new Set<string>()
  const add = async (value: string | undefined): Promise<void> => {
    if (value) {
      roots.add(await canonicalRemovalRoot(value))
    }
  }
  for (const item of event.paths ?? []) {
    await add(item)
  }
  await add(event.repoPath)
  for (const worktreeId of event.worktreeIds ?? []) {
    const parsed = splitWorktreeIdForFilesystem(worktreeId)
    if (parsed) {
      await add(parsed.worktreePath)
    }
  }
  for (const root of await deps.pool.matchingCanonicalRoots(event)) {
    await add(root)
  }
  if (event.repoRemoved && event.repoPath && event.repoKind !== 'folder') {
    const repoRoot = await canonicalRemovalRoot(event.repoPath)
    for (const authorizedRoot of await deps.authorizations.listAuthorizedRoots()) {
      const canonicalAuthorized = await canonicalRemovalRoot(authorizedRoot)
      if (comparableLocalPath(canonicalAuthorized) === comparableLocalPath(repoRoot)) {
        roots.add(canonicalAuthorized)
        continue
      }
      if (
        (await isLinkedGitWorktreeOfRepo(repoRoot, canonicalAuthorized)) &&
        !(await isRegisteredLocalProjectRoot(deps.workspaces, canonicalAuthorized))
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
  const roots = await collectRemovalRoots(event, deps)
  const stopping = deps.pool.stopMatching(event)
  let authorizationError: unknown
  try {
    await deps.authorizations.removeAuthorized(roots)
  } catch (error) {
    authorizationError = error
  }
  await stopping
  if (authorizationError) {
    throw authorizationError
  }
}
