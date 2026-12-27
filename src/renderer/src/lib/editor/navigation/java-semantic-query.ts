import type * as Monaco from 'monaco-editor'
import type {
  JavaNavigationLocation,
  JavaNavigationQueryKind,
  JavaNavigationQueryRequest,
  JavaNavigationStatus
} from '../../../../../shared/java-navigation/java-navigation-contract'
import { resolveModelNavContext } from './monaco-navigation-context'
import type { ResolvedEditorNavContext } from './monaco-navigation-providers'

export type SemanticNavigationTarget = {
  filePath: string
  relativePath: string
  line: number
  column: number
  endLine: number
  endColumn: number
}

export type JavaSemanticOutcome =
  | { mode: 'not-applicable' }
  | { mode: 'cancelled' }
  | {
      mode: 'semantic'
      ctx: ResolvedEditorNavContext
      status: JavaNavigationStatus
      targets: SemanticNavigationTarget[]
      externalTargetsSkipped?: number
    }
  | {
      mode: 'fallback'
      ctx: ResolvedEditorNavContext
      status: JavaNavigationStatus
      reason: string
      error?: string
    }

let requestSequence = 0

function nextRequestId(): string {
  requestSequence += 1
  return `java-nav-${Date.now()}-${requestSequence}`
}

export function javaNavigationApi(): NonNullable<Window['api']['javaNavigation']> | undefined {
  if (typeof window === 'undefined') {
    return undefined
  }
  return window.api?.javaNavigation
}

export function isJavaSemanticContext(
  ctx: ResolvedEditorNavContext | null
): ctx is ResolvedEditorNavContext {
  if (!ctx || !ctx.localHost || ctx.mode === 'diff' || ctx.runtimeEnvironmentId !== null) {
    return false
  }
  return (ctx.relativePath || ctx.filePath).toLowerCase().endsWith('.java')
}

export function javaNavigationSessionKey(ctx: ResolvedEditorNavContext): string {
  return `${ctx.worktreeId}|${ctx.worktreePath}`
}

export function javaNavigationSessionArgs(
  ctx: ResolvedEditorNavContext
): Pick<
  JavaNavigationQueryRequest,
  'worktreeId' | 'projectRoot' | 'executionHostId' | 'runtimeEnvironmentId'
> {
  return {
    worktreeId: ctx.worktreeId,
    projectRoot: ctx.worktreePath,
    executionHostId: 'local',
    runtimeEnvironmentId: ctx.runtimeEnvironmentId
  }
}

function targetFromLocation(location: JavaNavigationLocation): SemanticNavigationTarget | null {
  if (!location.filePath || !location.range) {
    return null
  }
  if (location.relativePath.startsWith('../') || location.relativePath.startsWith('..\\')) {
    return null
  }
  const line = location.range.start.line + 1
  const column = location.range.start.character + 1
  const endLine = location.range.end.line + 1
  const endColumn = location.range.end.character + 1
  if (line < 1 || column < 1 || endLine < line || endColumn < 1) {
    return null
  }
  return {
    filePath: location.filePath,
    relativePath: location.relativePath,
    line,
    column,
    endLine,
    endColumn
  }
}

export async function queryJavaSemanticNavigation(input: {
  model: Monaco.editor.ITextModel
  position: Monaco.IPosition
  token: Monaco.CancellationToken
  kind: JavaNavigationQueryKind
  includeDeclaration?: boolean
}): Promise<JavaSemanticOutcome> {
  const { model, position, token, kind } = input
  const ctx = resolveModelNavContext(model)
  if (!isJavaSemanticContext(ctx)) {
    return { mode: 'not-applicable' }
  }
  if (token.isCancellationRequested) {
    return { mode: 'cancelled' }
  }
  const api = javaNavigationApi()
  if (!api) {
    return {
      mode: 'fallback',
      ctx,
      status: {
        state: 'unavailable',
        reason: 'desktop-api-unavailable',
        projectRoot: ctx.worktreePath
      },
      reason: 'desktop-api-unavailable'
    }
  }
  const requestId = nextRequestId()
  const documentVersion = model.getVersionId()
  const documentText = model.getValue()
  let aborted = false
  const cancelSub = token.onCancellationRequested(() => {
    aborted = true
    void api.cancel({ requestId }).catch(() => {})
  })
  let result
  try {
    result = await api.query({
      ...javaNavigationSessionArgs(ctx),
      requestId,
      filePath: ctx.filePath,
      relativePath: ctx.relativePath,
      languageId: 'java',
      documentText,
      documentVersion,
      position: {
        line: Math.max(0, position.lineNumber - 1),
        character: Math.max(0, position.column - 1)
      },
      kind,
      includeDeclaration: input.includeDeclaration
    })
  } catch (error) {
    if (aborted || token.isCancellationRequested) {
      return { mode: 'cancelled' }
    }
    const message = error instanceof Error ? error.message : 'Java navigation IPC failed'
    return {
      mode: 'fallback',
      ctx,
      status: {
        state: 'unavailable',
        reason: 'ipc-error',
        detail: message,
        projectRoot: ctx.worktreePath
      },
      reason: 'ipc-error',
      error: message
    }
  } finally {
    cancelSub.dispose()
  }
  if (aborted || token.isCancellationRequested || result.cancelled) {
    return { mode: 'cancelled' }
  }
  const currentCtx = resolveModelNavContext(model)
  if (
    model.isDisposed() ||
    model.getVersionId() !== documentVersion ||
    model.getValue() !== documentText ||
    !isJavaSemanticContext(currentCtx) ||
    currentCtx.worktreeId !== ctx.worktreeId ||
    currentCtx.worktreePath !== ctx.worktreePath ||
    currentCtx.filePath !== ctx.filePath
  ) {
    return { mode: 'cancelled' }
  }
  if (result.status.state === 'ready' && !result.error) {
    const targets = result.locations
      .map(targetFromLocation)
      .filter((target): target is SemanticNavigationTarget => target !== null)
    return {
      mode: 'semantic',
      ctx,
      status: result.status,
      targets,
      ...(result.externalTargetsSkipped
        ? { externalTargetsSkipped: result.externalTargetsSkipped }
        : {})
    }
  }
  const status = result.error
    ? {
        ...result.status,
        state: 'unavailable' as const,
        reason: 'query-error',
        detail: result.error
      }
    : result.status
  return {
    mode: 'fallback',
    ctx,
    status,
    reason: status.reason ?? status.state,
    ...(result.error ? { error: result.error } : {})
  }
}
