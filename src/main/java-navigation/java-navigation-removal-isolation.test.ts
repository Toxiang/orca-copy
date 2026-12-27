import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { FolderWorkspace } from '../../shared/folder-workspaces/folder-workspace-types'
import type { Repo } from '../../shared/repository/repo-types'
import { folderWorkspaceKey } from '../../shared/workspace/identity/workspace-scope'
import { JavaNavigationAuthorizationStore } from './java-navigation-authorization-store'
import { JavaNavigationManager } from './java-navigation-manager'
import { parseSessionArgs } from './java-navigation-request'
import { JavaNavigationSessionPool } from './java-navigation-session-pool'
import {
  canonicalizeExistingDirectory,
  type JavaNavigationWorkspaceCatalog
} from './java-navigation-workspace'
import {
  isLocalJavaNavigationRemovalHost,
  type JavaNavigationWorkspaceRemovedEvent
} from './java-navigation-workspace-lifecycle'
import { applyJavaNavigationWorkspaceRemoval } from './java-navigation-workspace-removal'

const roots: string[] = []
const pools: JavaNavigationSessionPool[] = []

function createRoot(): string {
  const root = mkdtempSync(path.join(tmpdir(), 'orca-java-nav-removal-'))
  roots.push(root)
  return root
}

function createLinkedWorktree(repoRoot: string, worktreeRoot: string): void {
  const adminDir = path.join(repoRoot, '.git', 'worktrees', 'linked-wt')
  mkdirSync(adminDir, { recursive: true })
  mkdirSync(worktreeRoot, { recursive: true })
  const dotGit = path.join(worktreeRoot, '.git')
  writeFileSync(dotGit, `gitdir: ${adminDir}\n`, 'utf8')
  writeFileSync(path.join(adminDir, 'gitdir'), `${dotGit}\n`, 'utf8')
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

afterEach(() => {
  for (const pool of pools.splice(0)) {
    pool.disposeAll()
  }
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true })
  }
})

describe('Java navigation project removal isolation', () => {
  it('ignores remote-host removal events and cleans persisted linked worktree auth only on local removal', async () => {
    const root = createRoot()
    const userData = path.join(root, 'userData')
    const repoRoot = path.join(root, 'repo')
    const linkedWorktree = path.join(root, 'linked-worktree')
    const independentRoot = path.join(root, 'independent')
    const folderRoot = path.join(root, 'folder-workspace')
    mkdirSync(repoRoot, { recursive: true })
    mkdirSync(independentRoot, { recursive: true })
    mkdirSync(folderRoot, { recursive: true })
    createLinkedWorktree(repoRoot, linkedWorktree)

    const repos = [repo('repo-1', repoRoot, 'git'), repo('repo-2', independentRoot, 'folder')]
    const folders = [folderWorkspace('fw-1', folderRoot)]
    const workspaces: JavaNavigationWorkspaceCatalog = {
      getRepos: () => repos,
      getFolderWorkspaces: () => folders,
      getFolderWorkspace: (id) => folders.find((folder) => folder.id === id)
    }
    const authorizations = new JavaNavigationAuthorizationStore(userData)
    const canonicalRepo = (await canonicalizeExistingDirectory(repoRoot))!
    const canonicalLinked = (await canonicalizeExistingDirectory(linkedWorktree))!
    const canonicalIndependent = (await canonicalizeExistingDirectory(independentRoot))!
    const canonicalFolder = (await canonicalizeExistingDirectory(folderRoot))!
    for (const target of [canonicalRepo, canonicalLinked, canonicalIndependent, canonicalFolder]) {
      await authorizations.setAuthorized(target, true)
    }
    const pool = new JavaNavigationSessionPool({
      appPath: root,
      userData,
      isPackaged: false
    })
    pools.push(pool)
    const acquire = (worktreeId: string, projectRoot: string, canonicalRoot: string) => {
      const parsed = parseSessionArgs({
        worktreeId,
        projectRoot,
        executionHostId: 'local',
        runtimeEnvironmentId: null
      })
      return pool.acquire({ usable: true, parsed, canonicalRoot, authorized: true }, true)!
    }
    const repoEntry = acquire(`repo-1::${repoRoot}`, repoRoot, canonicalRepo)
    const independentEntry = acquire(
      `repo-2::${independentRoot}`,
      independentRoot,
      canonicalIndependent
    )
    const folderEntry = acquire(folderWorkspaceKey('fw-1'), folderRoot, canonicalFolder)
    const deps = { authorizations, pool, workspaces }
    const repoRemoved: JavaNavigationWorkspaceRemovedEvent = {
      hostId: 'ssh:build-box',
      repoId: 'repo-1',
      repoPath: repoRoot,
      repoKind: 'git',
      repoRemoved: true,
      paths: [repoRoot]
    }

    await applyJavaNavigationWorkspaceRemoval(repoRemoved, deps)

    expect(pool.isCurrent(repoEntry)).toBe(true)
    expect(pool.isCurrent(independentEntry)).toBe(true)
    expect(pool.isCurrent(folderEntry)).toBe(true)
    for (const target of [canonicalRepo, canonicalLinked, canonicalIndependent, canonicalFolder]) {
      expect(await authorizations.isAuthorized(target)).toBe(true)
    }

    await applyJavaNavigationWorkspaceRemoval({ ...repoRemoved, hostId: 'local' }, deps)
    await applyJavaNavigationWorkspaceRemoval({ ...repoRemoved, hostId: 'local' }, deps)

    expect(pool.isCurrent(repoEntry)).toBe(false)
    expect(repoEntry.session.isClosed()).toBe(true)
    expect(pool.isCurrent(independentEntry)).toBe(true)
    expect(pool.isCurrent(folderEntry)).toBe(true)
    expect(await authorizations.isAuthorized(canonicalRepo)).toBe(false)
    expect(await authorizations.isAuthorized(canonicalLinked)).toBe(false)
    expect(await authorizations.isAuthorized(canonicalIndependent)).toBe(true)
    expect(await authorizations.isAuthorized(canonicalFolder)).toBe(true)

    await applyJavaNavigationWorkspaceRemoval(
      {
        hostId: 'ssh:build-box',
        worktreeIds: [folderWorkspaceKey('fw-1')],
        paths: [folderRoot]
      },
      deps
    )
    expect(pool.isCurrent(folderEntry)).toBe(true)
    expect(await authorizations.isAuthorized(canonicalFolder)).toBe(true)

    await Promise.all([
      applyJavaNavigationWorkspaceRemoval(
        { worktreeIds: [folderWorkspaceKey('fw-1')], paths: [folderRoot] },
        deps
      ),
      applyJavaNavigationWorkspaceRemoval(
        { worktreeIds: [folderWorkspaceKey('fw-1')], paths: [folderRoot] },
        deps
      )
    ])
    expect(pool.isCurrent(folderEntry)).toBe(false)
    expect(await authorizations.isAuthorized(canonicalFolder)).toBe(false)
    expect(await authorizations.isAuthorized(canonicalIndependent)).toBe(true)
    expect(pool.isCurrent(independentEntry)).toBe(true)
    expect(isLocalJavaNavigationRemovalHost(undefined)).toBe(true)
    expect(isLocalJavaNavigationRemovalHost('ssh:build-box')).toBe(false)
  })

  it('still stops the local session and preserves other auth when auth cleanup reports an error', async () => {
    const root = createRoot()
    const userData = path.join(root, 'userData')
    const projectRoot = path.join(root, 'project')
    mkdirSync(projectRoot, { recursive: true })
    const canonicalProject = (await canonicalizeExistingDirectory(projectRoot))!
    const authorizations = new JavaNavigationAuthorizationStore(userData)
    await authorizations.setAuthorized(canonicalProject, true)
    const pool = new JavaNavigationSessionPool({
      appPath: root,
      userData,
      isPackaged: false
    })
    pools.push(pool)
    const parsed = parseSessionArgs({
      worktreeId: `repo-1::${projectRoot}`,
      projectRoot,
      executionHostId: 'local',
      runtimeEnvironmentId: null
    })
    const entry = pool.acquire(
      { usable: true, parsed, canonicalRoot: canonicalProject, authorized: true },
      true
    )!
    await expect(
      applyJavaNavigationWorkspaceRemoval(
        { repoId: 'repo-1', paths: [projectRoot], hostId: 'local' },
        {
          authorizations: {
            listAuthorizedRoots: () => authorizations.listAuthorizedRoots(),
            removeAuthorized: () => {
              throw new Error('disk full')
            }
          },
          pool,
          workspaces: { getRepos: () => [], getFolderWorkspaces: () => [] }
        }
      )
    ).rejects.toThrow('disk full')
    expect(pool.isCurrent(entry)).toBe(false)
    expect(entry.session.isClosed()).toBe(true)
    expect(await authorizations.isAuthorized(canonicalProject)).toBe(true)
  })

  it('filters removal events through the manager by real host and preserves independent project auth', async () => {
    const root = createRoot()
    const userData = path.join(root, 'userData')
    const repoRoot = path.join(root, 'repo')
    const linkedWorktree = path.join(root, 'linked-worktree')
    const independentRoot = path.join(root, 'independent')
    mkdirSync(repoRoot, { recursive: true })
    mkdirSync(independentRoot, { recursive: true })
    createLinkedWorktree(repoRoot, linkedWorktree)
    const repos = [repo('repo-1', repoRoot, 'git'), repo('repo-2', independentRoot, 'folder')]
    const manager = new JavaNavigationManager({
      appPath: root,
      userData,
      isPackaged: false,
      workspaces: {
        getRepos: () => repos,
        getFolderWorkspaces: () => []
      }
    })
    const argsFor = (worktreeId: string, projectRoot: string) => ({
      worktreeId,
      projectRoot,
      executionHostId: 'local' as const,
      runtimeEnvironmentId: null
    })
    try {
      expect(
        (
          await manager.setAuthorization({
            ...argsFor(`repo-1::${repoRoot}`, repoRoot),
            authorized: true
          })
        ).authorized
      ).toBe(true)
      expect(
        (
          await manager.setAuthorization({
            ...argsFor(`repo-1::${linkedWorktree}`, linkedWorktree),
            authorized: true
          })
        ).authorized
      ).toBe(true)
      expect(
        (
          await manager.setAuthorization({
            ...argsFor(`repo-2::${independentRoot}`, independentRoot),
            authorized: true
          })
        ).authorized
      ).toBe(true)

      const event = {
        repoId: 'repo-1',
        repoPath: repoRoot,
        repoKind: 'git' as const,
        repoRemoved: true,
        paths: [repoRoot]
      }
      await manager.handleWorkspaceRemoved({ ...event, hostId: 'ssh:build-box' })
      expect((await manager.status(argsFor(`repo-1::${repoRoot}`, repoRoot))).authorized).toBe(true)
      expect(
        (await manager.status(argsFor(`repo-1::${linkedWorktree}`, linkedWorktree))).authorized
      ).toBe(true)
      expect(
        (await manager.status(argsFor(`repo-2::${independentRoot}`, independentRoot))).authorized
      ).toBe(true)

      await manager.handleWorkspaceRemoved({ ...event, hostId: 'local' })
      expect((await manager.status(argsFor(`repo-1::${repoRoot}`, repoRoot))).authorized).toBe(
        false
      )
      expect(
        (await manager.status(argsFor(`repo-1::${linkedWorktree}`, linkedWorktree))).authorized
      ).toBe(false)
      expect(
        (await manager.status(argsFor(`repo-2::${independentRoot}`, independentRoot))).authorized
      ).toBe(true)
    } finally {
      manager.disposeAll()
    }
  })
})
