import { createHash } from 'node:crypto'
import path from 'node:path'
import { getRepoIdFromWorktreeId } from '../../shared/worktree/id'
import type { JavaNavigationAccess } from './java-navigation-access'
import { JavaCallHierarchyRegistry } from './java-call-hierarchy-registry'
import { JavaNavigationSession } from './java-navigation-session'
import { canonicalizeExistingDirectory, comparableLocalPath } from './java-navigation-workspace'
import type { JavaNavigationWorkspaceRemovedEvent } from './java-navigation-workspace-lifecycle'

export type JavaNavigationSessionEntry = {
  session: JavaNavigationSession
  worktreeId: string
  canonicalRoot: string
  callHierarchy: JavaCallHierarchyRegistry
}

export type JavaNavigationSessionPoolOptions = {
  appPath: string
  userData: string
  isPackaged: boolean
  resourcesPath?: string
}

function sessionKey(canonicalRoot: string): string {
  const resolved = path.resolve(canonicalRoot)
  return `local|${process.platform === 'win32' ? resolved.toLowerCase() : resolved}`
}

export class JavaNavigationSessionPool {
  private readonly options: JavaNavigationSessionPoolOptions
  private readonly sessions = new Map<string, JavaNavigationSessionEntry>()
  private readonly stopping = new Map<
    string,
    { entry: JavaNavigationSessionEntry; promise: Promise<void> }
  >()
  private readonly pendingRequests = new Map<string, { entry: JavaNavigationSessionEntry }>()

  constructor(options: JavaNavigationSessionPoolOptions) {
    this.options = options
  }

  private dataDirectory(key: string): string {
    const digest = createHash('sha256').update(key).digest('hex').slice(0, 24)
    return path.join(this.options.userData, 'java-navigation', 'sessions', digest)
  }

  acquire(
    access: JavaNavigationAccess & { usable: true },
    create: boolean
  ): JavaNavigationSessionEntry | null {
    const key = sessionKey(access.canonicalRoot)
    let entry = this.sessions.get(key)
    if (!entry && create) {
      const session = new JavaNavigationSession({
        worktreeId: access.parsed.worktreeId,
        projectRoot: access.canonicalRoot,
        hostId: 'local',
        dataDir: this.dataDirectory(key),
        appPath: this.options.appPath,
        userData: this.options.userData,
        isPackaged: this.options.isPackaged,
        ...(this.options.resourcesPath ? { resourcesPath: this.options.resourcesPath } : {})
      })
      entry = {
        session,
        worktreeId: access.parsed.worktreeId,
        canonicalRoot: access.canonicalRoot,
        callHierarchy: new JavaCallHierarchyRegistry(access.canonicalRoot)
      }
      this.sessions.set(key, entry)
    }
    return entry ?? null
  }

  isCurrent(entry: JavaNavigationSessionEntry): boolean {
    return this.sessions.get(sessionKey(entry.canonicalRoot)) === entry
  }

  addPending(requestId: string, entry: JavaNavigationSessionEntry): void {
    this.pendingRequests.set(requestId, { entry })
  }

  removePending(requestId: string, entry: JavaNavigationSessionEntry): void {
    if (this.pendingRequests.get(requestId)?.entry === entry) {
      this.pendingRequests.delete(requestId)
    }
  }

  cancel(requestId: string): void {
    this.pendingRequests.get(requestId)?.entry.session.cancel(requestId)
  }

  private detach(key: string, entry: JavaNavigationSessionEntry): void {
    if (this.sessions.get(key) === entry) {
      this.sessions.delete(key)
    }
    for (const [requestId, pending] of this.pendingRequests) {
      if (pending.entry === entry) {
        this.pendingRequests.delete(requestId)
      }
    }
    entry.callHierarchy.clear()
    entry.session.abortPending()
  }

  private async stopEntry(entry: JavaNavigationSessionEntry): Promise<void> {
    try {
      await entry.session.stop()
    } catch (error) {
      console.warn('[java-navigation] failed to stop session', error)
    }
  }

  private stopTracked(key: string, entry: JavaNavigationSessionEntry): Promise<void> {
    const existing = this.stopping.get(key)
    if (existing) {
      return existing.promise
    }
    this.detach(key, entry)
    let promise: Promise<void>
    promise = this.stopEntry(entry).finally(() => {
      if (this.stopping.get(key)?.promise === promise) {
        this.stopping.delete(key)
      }
    })
    this.stopping.set(key, { entry, promise })
    return promise
  }

  private async eventMatches(
    event: JavaNavigationWorkspaceRemovedEvent
  ): Promise<Map<string, JavaNavigationSessionEntry>> {
    const pathKeys = new Set(
      await Promise.all(
        (event.paths ?? []).map(async (item) =>
          comparableLocalPath((await canonicalizeExistingDirectory(item)) ?? path.resolve(item))
        )
      )
    )
    const worktreeIds = new Set(event.worktreeIds ?? [])
    const matches = new Map<string, JavaNavigationSessionEntry>()
    const consider = (key: string, entry: JavaNavigationSessionEntry): void => {
      const repoMatch =
        event.repoId !== undefined && getRepoIdFromWorktreeId(entry.worktreeId) === event.repoId
      const worktreeMatch = worktreeIds.has(entry.worktreeId)
      const pathMatch = pathKeys.has(comparableLocalPath(entry.canonicalRoot))
      if (repoMatch || worktreeMatch || pathMatch) {
        matches.set(key, entry)
      }
    }
    for (const [key, entry] of this.sessions) {
      consider(key, entry)
    }
    for (const [key, stopping] of this.stopping) {
      consider(key, stopping.entry)
    }
    return matches
  }

  async matchingCanonicalRoots(event: JavaNavigationWorkspaceRemovedEvent): Promise<string[]> {
    const matches = await this.eventMatches(event)
    return [...new Set([...matches.values()].map((entry) => entry.canonicalRoot))]
  }

  async stopRoot(canonicalRoot: string): Promise<void> {
    const key = sessionKey(canonicalRoot)
    const stopping = this.stopping.get(key)
    if (stopping) {
      await stopping.promise
      return
    }
    const entry = this.sessions.get(key)
    if (!entry) {
      return
    }
    await this.stopTracked(key, entry)
  }

  async stopMatching(event: JavaNavigationWorkspaceRemovedEvent): Promise<void> {
    const matches = await this.eventMatches(event)
    await Promise.all([...matches].map(([key, entry]) => this.stopTracked(key, entry)))
  }

  disposeAll(): void {
    const entries = new Set<JavaNavigationSessionEntry>()
    for (const entry of this.sessions.values()) {
      entries.add(entry)
    }
    for (const stopping of this.stopping.values()) {
      entries.add(stopping.entry)
    }
    for (const entry of entries) {
      entry.callHierarchy.clear()
      entry.session.abortPending()
      entry.session.dispose()
    }
    this.sessions.clear()
    this.stopping.clear()
    this.pendingRequests.clear()
  }
}
