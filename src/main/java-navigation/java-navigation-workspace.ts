import { readFileSync, realpathSync, statSync } from 'node:fs'
import path from 'node:path'
import {
  getRepoExecutionHostId,
  LOCAL_EXECUTION_HOST_ID
} from '../../shared/execution-host/execution-host'
import type { FolderWorkspace } from '../../shared/folder-workspaces/folder-workspace-types'
import type { Repo } from '../../shared/repository/repo-types'
import { isFolderRepo } from '../../shared/repository/repo-kind'
import { parseWorkspaceKey } from '../../shared/workspace/identity/workspace-scope'
import { splitWorktreeIdForFilesystem } from '../../shared/worktree/id'

export type JavaNavigationWorkspaceCatalog = {
  getRepos?: () => readonly Repo[]
  getFolderWorkspaces?: () => readonly FolderWorkspace[]
  getFolderWorkspace?: (id: string) => FolderWorkspace | undefined
}

function canonicalExistingPath(target: string, kind: 'dir' | 'file'): string | null {
  try {
    const canonical = realpathSync.native(target)
    const stats = statSync(canonical)
    if (kind === 'dir' ? stats.isDirectory() : stats.isFile()) {
      return canonical
    }
  } catch {}
  return null
}

export function canonicalizeExistingDirectory(target: string): string | null {
  return canonicalExistingPath(target, 'dir')
}

export function canonicalizeExistingFile(target: string): string | null {
  return canonicalExistingPath(target, 'file')
}

export function comparableLocalPath(target: string): string {
  const resolved = path.resolve(target)
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved
}

function samePath(left: string, right: string): boolean {
  return comparableLocalPath(left) === comparableLocalPath(right)
}

export function isStrictlyInsideCanonicalRoot(root: string, target: string): boolean {
  const relative = path.relative(comparableLocalPath(root), comparableLocalPath(target))
  return relative.length > 0 && !relative.startsWith('..') && !path.isAbsolute(relative)
}

type GitMarker = { dir: string; isFile: boolean }

function readGitMarker(worktreeRoot: string): GitMarker | null {
  const dotGit = path.join(worktreeRoot, '.git')
  let stats
  try {
    stats = statSync(dotGit)
  } catch {
    return null
  }
  if (stats.isDirectory()) {
    const dir = canonicalizeExistingDirectory(dotGit)
    return dir ? { dir, isFile: false } : null
  }
  if (!stats.isFile()) {
    return null
  }
  let content: string
  try {
    content = readFileSync(dotGit, 'utf8')
  } catch {
    return null
  }
  const match = /^gitdir:\s*(.+?)\s*$/m.exec(content)
  if (!match) {
    return null
  }
  const dir = canonicalizeExistingDirectory(path.resolve(worktreeRoot, match[1].trim()))
  return dir ? { dir, isFile: true } : null
}

function resolveCommonGitDir(repoRoot: string): string | null {
  const marker = readGitMarker(repoRoot)
  if (!marker) {
    return null
  }
  if (!marker.isFile) {
    return marker.dir
  }
  try {
    const common = readFileSync(path.join(marker.dir, 'commondir'), 'utf8').trim()
    if (common) {
      const dir = canonicalizeExistingDirectory(path.resolve(marker.dir, common))
      if (dir) {
        return dir
      }
    }
  } catch {}
  return marker.dir
}

export function isLinkedGitWorktreeOfRepo(repoRoot: string, projectRoot: string): boolean {
  const commonDir = resolveCommonGitDir(repoRoot)
  if (!commonDir) {
    return false
  }
  const worktreesDir = canonicalizeExistingDirectory(path.join(commonDir, 'worktrees'))
  if (!worktreesDir) {
    return false
  }
  const marker = readGitMarker(projectRoot)
  if (!marker || !marker.isFile) {
    return false
  }
  const relative = path.relative(comparableLocalPath(worktreesDir), comparableLocalPath(marker.dir))
  if (
    !relative ||
    relative.startsWith('..') ||
    path.isAbsolute(relative) ||
    relative.includes(path.sep)
  ) {
    return false
  }
  let backPointer: string
  try {
    backPointer = readFileSync(path.join(marker.dir, 'gitdir'), 'utf8').trim()
  } catch {
    return false
  }
  if (!backPointer) {
    return false
  }
  const backPath = path.resolve(marker.dir, backPointer)
  const expectedDotGit = path.join(projectRoot, '.git')
  if (samePath(backPath, expectedDotGit)) {
    return true
  }
  const backCanonical = canonicalizeExistingFile(backPath)
  const expectedCanonical = canonicalizeExistingFile(expectedDotGit)
  return Boolean(backCanonical && expectedCanonical && samePath(backCanonical, expectedCanonical))
}

function localCatalogEntries(catalog: JavaNavigationWorkspaceCatalog): {
  repos: readonly Repo[]
  folders: readonly FolderWorkspace[]
} {
  let repos: readonly Repo[] = []
  let folders: readonly FolderWorkspace[] = []
  try {
    repos = catalog.getRepos?.() ?? []
  } catch {}
  try {
    folders = catalog.getFolderWorkspaces?.() ?? []
  } catch {}
  return { repos, folders }
}

export function isTrustedLocalWorkspace(
  catalog: JavaNavigationWorkspaceCatalog,
  worktreeId: string,
  canonicalRoot: string
): boolean {
  const { repos, folders } = localCatalogEntries(catalog)
  const parsedWorktree = splitWorktreeIdForFilesystem(worktreeId)
  const parsedRoot = parsedWorktree
    ? canonicalizeExistingDirectory(parsedWorktree.worktreePath)
    : null

  if (parsedWorktree && parsedRoot && samePath(parsedRoot, canonicalRoot)) {
    for (const repo of repos) {
      if (
        repo.id !== parsedWorktree.repoId ||
        getRepoExecutionHostId(repo) !== LOCAL_EXECUTION_HOST_ID
      ) {
        continue
      }
      const repoRoot = canonicalizeExistingDirectory(repo.path)
      if (!repoRoot) {
        continue
      }
      if (isFolderRepo(repo)) {
        if (samePath(repoRoot, canonicalRoot)) {
          return true
        }
        continue
      }
      if (samePath(repoRoot, canonicalRoot) || isLinkedGitWorktreeOfRepo(repoRoot, canonicalRoot)) {
        return true
      }
    }
  }

  const folderIds = new Set<string>([worktreeId])
  const scope = parseWorkspaceKey(worktreeId)
  if (scope?.type === 'folder') {
    folderIds.add(scope.folderWorkspaceId)
  } else if (scope?.type === 'worktree') {
    folderIds.add(scope.worktreeId)
  }
  const candidates = [...folders]
  try {
    const direct = catalog.getFolderWorkspace?.(worktreeId)
    if (direct) {
      candidates.push(direct)
    }
  } catch {}
  for (const folder of candidates) {
    if (!folderIds.has(folder.id) || getRepoExecutionHostId(folder) !== LOCAL_EXECUTION_HOST_ID) {
      continue
    }
    const folderRoot = canonicalizeExistingDirectory(folder.folderPath)
    if (folderRoot && samePath(folderRoot, canonicalRoot)) {
      return true
    }
  }
  return false
}

export function isRegisteredLocalProjectRoot(
  catalog: JavaNavigationWorkspaceCatalog,
  canonicalRoot: string
): boolean {
  const { repos, folders } = localCatalogEntries(catalog)
  for (const repo of repos) {
    if (getRepoExecutionHostId(repo) !== LOCAL_EXECUTION_HOST_ID) {
      continue
    }
    const repoRoot = canonicalizeExistingDirectory(repo.path)
    if (repoRoot && samePath(repoRoot, canonicalRoot)) {
      return true
    }
  }
  for (const folder of folders) {
    if (getRepoExecutionHostId(folder) !== LOCAL_EXECUTION_HOST_ID) {
      continue
    }
    const folderRoot = canonicalizeExistingDirectory(folder.folderPath)
    if (folderRoot && samePath(folderRoot, canonicalRoot)) {
      return true
    }
  }
  return false
}
