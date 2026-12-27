import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { FolderWorkspace } from '../../shared/folder-workspaces/folder-workspace-types'
import type { Repo } from '../../shared/repository/repo-types'
import {
  canonicalizeExistingDirectory,
  isTrustedLocalWorkspace,
  type JavaNavigationWorkspaceCatalog
} from './java-navigation-workspace'

const roots: string[] = []

function createRoot(): string {
  const root = mkdtempSync(path.join(tmpdir(), 'orca-java-nav-workspace-'))
  roots.push(root)
  return root
}

function writeLinkedWorktreeMetadata(repoRoot: string, worktreeRoot: string): string {
  const adminDir = path.join(repoRoot, '.git', 'worktrees', 'linked-wt')
  mkdirSync(adminDir, { recursive: true })
  mkdirSync(worktreeRoot, { recursive: true })
  const dotGit = path.join(worktreeRoot, '.git')
  writeFileSync(dotGit, `gitdir: ${adminDir}\n`, 'utf8')
  writeFileSync(path.join(adminDir, 'gitdir'), `${dotGit}\n`, 'utf8')
  return adminDir
}

function repo(id: string, repoPath: string, kind: Repo['kind']): Repo {
  return { id, path: repoPath, displayName: id, badgeColor: '', addedAt: 0, kind }
}

function folderWorkspace(id: string, folderPath: string): FolderWorkspace {
  return {
    id,
    projectGroupId: 'group-1',
    name: id,
    folderPath,
    linkedTask: null,
    comment: '',
    isArchived: false,
    isUnread: false,
    isPinned: false,
    sortOrder: 0,
    lastActivityAt: 0,
    createdAt: 0,
    updatedAt: 0
  }
}

function catalog(repos: Repo[], folders: FolderWorkspace[] = []): JavaNavigationWorkspaceCatalog {
  return {
    getRepos: () => repos,
    getFolderWorkspaces: () => folders,
    getFolderWorkspace: (id) => folders.find((folder) => folder.id === id)
  }
}

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true })
  }
})

describe('JavaNavigationWorkspace trust boundary', () => {
  it('trusts registered roots, rejects nested subdirectories, and accepts linked worktree metadata', async () => {
    const root = createRoot()
    const repoRoot = path.join(root, 'repo')
    const nested = path.join(repoRoot, 'src', 'nested')
    const fakeNestedGit = path.join(repoRoot, 'src', 'fake-nested')
    const outside = path.join(root, 'outside')
    const worktree = path.join(root, 'linked-worktree')
    mkdirSync(nested, { recursive: true })
    mkdirSync(fakeNestedGit, { recursive: true })
    mkdirSync(outside, { recursive: true })
    const adminDir = writeLinkedWorktreeMetadata(repoRoot, worktree)
    writeFileSync(path.join(fakeNestedGit, '.git'), `gitdir: ${adminDir}\n`, 'utf8')

    const canonicalRepo = (await canonicalizeExistingDirectory(repoRoot))!
    const canonicalWorktree = (await canonicalizeExistingDirectory(worktree))!
    const catalogWithGit = catalog([repo('repo-git', repoRoot, 'git')])

    expect(
      await isTrustedLocalWorkspace(catalogWithGit, `repo-git::${repoRoot}`, canonicalRepo)
    ).toBe(true)
    expect(await isTrustedLocalWorkspace(catalogWithGit, `repo-git::${nested}`, nested)).toBe(false)
    expect(
      await isTrustedLocalWorkspace(catalogWithGit, `repo-git::${fakeNestedGit}`, fakeNestedGit)
    ).toBe(false)
    expect(await isTrustedLocalWorkspace(catalogWithGit, `other::${outside}`, outside)).toBe(false)
    expect(
      await isTrustedLocalWorkspace(catalogWithGit, `repo-git::${worktree}`, canonicalWorktree)
    ).toBe(true)
  })

  it('trusts folder repository/workspace roots exactly and rejects their children', async () => {
    const root = createRoot()
    const folderRepoRoot = path.join(root, 'folder-repo')
    const folderRepoChild = path.join(folderRepoRoot, 'api')
    const folderWorkspaceRoot = path.join(root, 'folder-workspace')
    const folderWorkspaceChild = path.join(folderWorkspaceRoot, 'app')
    mkdirSync(folderRepoChild, { recursive: true })
    mkdirSync(folderWorkspaceChild, { recursive: true })
    const catalogWithFolders = catalog(
      [repo('repo-folder', folderRepoRoot, 'folder')],
      [folderWorkspace('folder-ws-1', folderWorkspaceRoot)]
    )
    const canonicalRepo = (await canonicalizeExistingDirectory(folderRepoRoot))!
    const canonicalFolder = (await canonicalizeExistingDirectory(folderWorkspaceRoot))!

    expect(
      await isTrustedLocalWorkspace(
        catalogWithFolders,
        `repo-folder::${folderRepoRoot}`,
        canonicalRepo
      )
    ).toBe(true)
    expect(
      await isTrustedLocalWorkspace(
        catalogWithFolders,
        `repo-folder::${folderRepoChild}`,
        folderRepoChild
      )
    ).toBe(false)
    expect(await isTrustedLocalWorkspace(catalogWithFolders, 'folder-ws-1', canonicalFolder)).toBe(
      true
    )
    expect(
      await isTrustedLocalWorkspace(
        catalogWithFolders,
        `folder-ws-1::${folderWorkspaceChild}`,
        folderWorkspaceChild
      )
    ).toBe(false)
    expect(await isTrustedLocalWorkspace(catalogWithFolders, 'folder-ws-1', canonicalRepo)).toBe(
      false
    )
  })
})
