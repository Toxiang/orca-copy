import type {
  JavaCallHierarchyExpandResult,
  JavaCallHierarchyPrepareResult
} from '../../shared/java-navigation/java-navigation-contract'
import {
  buildAuthorizedCallHierarchyPrepare,
  resolveJavaNavigationAccess,
  withAuthorization,
  type JavaNavigationAccessDeps
} from './java-navigation-access'
import {
  parseCallHierarchyExpandRequest,
  parseCallHierarchyPrepareRequest
} from './java-navigation-request'
import {
  runJavaCallHierarchyExpand,
  runJavaCallHierarchyPrepare
} from './java-call-hierarchy-runner'
import type { JavaNavigationSessionPool } from './java-navigation-session-pool'

export class JavaCallHierarchyManager {
  private readonly deps: JavaNavigationAccessDeps
  private readonly pool: JavaNavigationSessionPool

  constructor(deps: JavaNavigationAccessDeps, pool: JavaNavigationSessionPool) {
    this.deps = deps
    this.pool = pool
  }

  async prepare(raw: unknown): Promise<JavaCallHierarchyPrepareResult> {
    const draft = parseCallHierarchyPrepareRequest(raw)
    const access = await resolveJavaNavigationAccess(draft.session, this.deps)
    if (!access.usable) {
      if (access.canonicalRoot) {
        await this.pool.stopRoot(access.canonicalRoot)
      }
      return { status: access.status, roots: [] }
    }
    const built = await buildAuthorizedCallHierarchyPrepare(draft, access)
    if ('status' in built) {
      return { status: built.status, roots: [] }
    }
    const entry = this.pool.acquire(access, true)
    if (!entry) {
      return {
        status: {
          state: 'idle',
          reason: 'authorized',
          projectRoot: access.canonicalRoot,
          authorized: true
        },
        roots: []
      }
    }
    this.pool.addPending(built.request.requestId, entry)
    let result: JavaCallHierarchyPrepareResult
    try {
      await entry.session.ensure()
      result = await runJavaCallHierarchyPrepare(entry.session, entry.callHierarchy, built.request)
    } catch (error) {
      result = {
        status: entry.session.statusSnapshot(),
        roots: [],
        error: error instanceof Error ? error.message : 'call hierarchy prepare failed'
      }
    } finally {
      this.pool.removePending(built.request.requestId, entry)
    }
    const fresh = await resolveJavaNavigationAccess(access.parsed, this.deps)
    if (fresh.usable && this.pool.isCurrent(entry)) {
      return { ...result, status: withAuthorization(result.status, true) }
    }
    const status = fresh.usable
      ? {
          state: 'idle' as const,
          reason: 'stopped',
          projectRoot: fresh.canonicalRoot,
          authorized: true
        }
      : fresh.status
    return { status, roots: [], cancelled: true }
  }

  async expand(raw: unknown): Promise<JavaCallHierarchyExpandResult> {
    const draft = parseCallHierarchyExpandRequest(raw)
    const access = await resolveJavaNavigationAccess(draft.session, this.deps)
    if (!access.usable) {
      if (access.canonicalRoot) {
        await this.pool.stopRoot(access.canonicalRoot)
      }
      return { status: access.status, calls: [] }
    }
    const entry = this.pool.acquire(access, false)
    if (!entry) {
      return {
        status: {
          state: 'idle',
          reason: 'not-started',
          projectRoot: access.canonicalRoot,
          authorized: true
        },
        calls: [],
        error: 'call-hierarchy-session-not-active'
      }
    }
    this.pool.addPending(draft.requestId, entry)
    let result: JavaCallHierarchyExpandResult
    try {
      result = await runJavaCallHierarchyExpand(entry.session, entry.callHierarchy, {
        worktreeId: access.parsed.worktreeId,
        projectRoot: access.canonicalRoot,
        executionHostId: 'local',
        runtimeEnvironmentId: null,
        requestId: draft.requestId,
        itemId: draft.itemId,
        direction: draft.direction
      })
    } catch (error) {
      result = {
        status: entry.session.statusSnapshot(),
        calls: [],
        error: error instanceof Error ? error.message : 'call hierarchy expand failed'
      }
    } finally {
      this.pool.removePending(draft.requestId, entry)
    }
    const fresh = await resolveJavaNavigationAccess(access.parsed, this.deps)
    if (fresh.usable && this.pool.isCurrent(entry)) {
      return { ...result, status: withAuthorization(result.status, true) }
    }
    const status = fresh.usable
      ? {
          state: 'idle' as const,
          reason: 'stopped',
          projectRoot: fresh.canonicalRoot,
          authorized: true
        }
      : fresh.status
    return { status, calls: [], cancelled: true }
  }
}
