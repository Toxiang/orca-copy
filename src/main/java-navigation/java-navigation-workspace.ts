import { readFile, realpath, stat } from 'node:fs/promises'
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

async function canonicalExistingPath(target: string, kind: 'dir' | 'file'): Promise<string | null> {
  try {
    const canonical = await realpath(target)
    const stats = await stat(canonical)
    if (kind === 'dir' ? stats.isDirectory() : stats.isFile()) {
      return canonical
    }
  } catch {}
  return null
}

export function canonicalizeExistingDirectory(target: string): Promise<string | null> {
  return canonicalExistingPath(target, 'dir')
}

export function canonicalizeExistingFile(target: string): Promise<string | null> {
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

async function readGitMarker(worktreeRoot: string): Promise<GitMarker | null> {
  const dotGit = path.join(worktreeRoot, '.git')
  let stats
  try {
    stats = await stat(dotGit)
  } catch {
    return null
  }
  if (stats.isDirectory()) {
    const dir = await canonicalizeExistingDirectory(dotGit)
    return dir ? { dir, isFile: false } : null
  }
  if (!stats.isFile()) {
    return null
  }
  let content: string
  try {
    content = await readFile(dotGit, 'utf8')
  } catch {
    return null
  }
  const match = /^gitdir:\s*(.+?)\s*$/m.exec(content)
  if (!match) {
    return null
  }
  const dir = await canonicalizeExistingDirectory(path.resolve(worktreeRoot, match[1].trim()))
  return dir ? { dir, isFile: true } : null
}

async function resolveCommonGitDir(repoRoot: string): Promise<string | null> {
  const marker = await readGitMarker(repoRoot)
  if (!marker) {
    return null
  }
  if (!marker.isFile) {
    return marker.dir
  }
  try {
    const common = (await readFile(path.join(marker.dir, 'commondir'), 'utf8')).trim()
    if (common) {
      const dir = await canonicalizeExistingDirectory(path.resolve(marker.dir, common))
      if (dir) {
        return dir
      }
    }
  } catch {}
  return marker.dir
}

export async function isLinkedGitWorktreeOfRepo(
  repoRoot: string,
  projectRoot: string
): Promise<boolean> {
  const commonDir = await resolveCommonGitDir(repoRoot)
  if (!commonDir) {
    return false
  }
  const worktreesDir = await canonicalizeExistingDirectory(path.join(commonDir, 'worktrees'))
  if (!worktreesDir) {
    return false
  }
  const marker = await readGitMarker(projectRoot)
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
    backPointer = (await readFile(path.join(marker.dir, 'gitdir'), 'utf8')).trim()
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
  const backCanonical = await canonicalizeExistingFile(backPath)
  const expectedCanonical = await canonicalizeExistingFile(expectedDotGit)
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

export async function isTrustedLocalWorkspace(
  catalog: JavaNavigationWorkspaceCatalog,
  worktreeId: string,
  canonicalRoot: string
): Promise<boolean> {
  const { repos, folders } = localCatalogEntries(catalog)
  const parsedWorktree = splitWorktreeIdForFilesystem(worktreeId)
  const parsedRoot = parsedWorktree
    ? await canonicalizeExistingDirectory(parsedWorktree.worktreePath)
    : null

  if (parsedWorktree && parsedRoot && samePath(parsedRoot, canonicalRoot)) {
    for (const repo of repos) {
      if (
        repo.id !== parsedWorktree.repoId ||
        getRepoExecutionHostId(repo) !== LOCAL_EXECUTION_HOST_ID
      ) {
        continue
      }
      const repoRoot = await canonicalizeExistingDirectory(repo.path)
      if (!repoRoot) {
        continue
      }
      if (isFolderRepo(repo)) {
        if (samePath(repoRoot, canonicalRoot)) {
          return true
        }
        continue
      }
      if (
        samePath(repoRoot, canonicalRoot) ||
        (await isLinkedGitWorktreeOfRepo(repoRoot, canonicalRoot))
      ) {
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
    const folderRoot = await canonicalizeExistingDirectory(folder.folderPath)
    if (folderRoot && samePath(folderRoot, canonicalRoot)) {
      return true
    }
  }
  return false
}

export async function isRegisteredLocalProjectRoot(
  catalog: JavaNavigationWorkspaceCatalog,
  canonicalRoot: string
): Promise<boolean> {
  const { repos, folders } = localCatalogEntries(catalog)
  for (const repo of repos) {
    if (getRepoExecutionHostId(repo) !== LOCAL_EXECUTION_HOST_ID) {
      continue
    }
    const repoRoot = await canonicalizeExistingDirectory(repo.path)
    if (repoRoot && samePath(repoRoot, canonicalRoot)) {
      return true
    }
  }
  for (const folder of folders) {
    if (getRepoExecutionHostId(folder) !== LOCAL_EXECUTION_HOST_ID) {
      continue
    }
    const folderRoot = await canonicalizeExistingDirectory(folder.folderPath)
    if (folderRoot && samePath(folderRoot, canonicalRoot)) {
      return true
    }
  }
  return false
}
