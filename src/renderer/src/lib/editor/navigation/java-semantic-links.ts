import type * as Monaco from 'monaco-editor'
import type { JavaNavigationQueryKind } from '../../../../../shared/java-navigation/java-navigation-contract'
import { areSameFilePaths } from './definition-candidate-ranking'
import { buildNavigationTargetUri, rememberCrossFileTarget } from './monaco-navigation-context'
import { hydrateCrossFilePreviewModels } from './monaco-navigation-preview-models'
import type { ResolvedEditorNavContext } from './monaco-navigation-providers'
import {
  javaNavigationSessionKey,
  type JavaSemanticOutcome,
  type SemanticNavigationTarget
} from './java-semantic-query'
import { recordJavaNavigationQuery } from './java-navigation-status'

function originSelectionRangeAt(
  model: Monaco.editor.ITextModel,
  position: Monaco.IPosition
): Monaco.IRange | undefined {
  const word = model.getWordAtPosition(position)
  if (!word) {
    return undefined
  }
  return {
    startLineNumber: position.lineNumber,
    startColumn: word.startColumn,
    endLineNumber: position.lineNumber,
    endColumn: word.endColumn
  }
}

export function originSelectionRangeForPosition(
  model: Monaco.editor.ITextModel,
  position: Monaco.IPosition
): Monaco.IRange | undefined {
  return originSelectionRangeAt(model, position)
}

function targetUriFor(
  monaco: typeof Monaco,
  model: Monaco.editor.ITextModel,
  ctx: ResolvedEditorNavContext,
  target: SemanticNavigationTarget
): { uri: Monaco.Uri; isSameFile: boolean } {
  const isSameFile =
    areSameFilePaths(target.filePath, ctx.filePath, ctx.worktreePath) ||
    areSameFilePaths(target.relativePath, ctx.relativePath, ctx.worktreePath)
  return {
    isSameFile,
    uri: isSameFile
      ? model.uri
      : buildNavigationTargetUri(
          monaco,
          target.filePath,
          ctx.worktreePath,
          ctx.worktreeId,
          ctx.runtimeEnvironmentId
        )
  }
}

function rememberTarget(
  ctx: ResolvedEditorNavContext,
  target: SemanticNavigationTarget,
  uri: Monaco.Uri,
  keepExisting = false
): void {
  rememberCrossFileTarget(
    uri.toString(),
    {
      filePath: target.filePath,
      relativePath: target.relativePath,
      worktreeId: ctx.worktreeId,
      runtimeEnvironmentId: ctx.runtimeEnvironmentId,
      line: target.line,
      column: target.column,
      matchLength:
        target.line === target.endLine ? Math.max(0, target.endColumn - target.column) : 0
    },
    keepExisting ? { keepExisting: true } : undefined
  )
}

export async function buildSemanticLocationLinks(
  monaco: typeof Monaco,
  model: Monaco.editor.ITextModel,
  ctx: ResolvedEditorNavContext,
  targets: readonly SemanticNavigationTarget[],
  originSelectionRange: Monaco.IRange | undefined,
  token: Monaco.CancellationToken
): Promise<Monaco.languages.LocationLink[] | null> {
  const links: Monaco.languages.LocationLink[] = []
  const previewTargets: { filePath: string; relativePath: string; uri: Monaco.Uri }[] = []
  for (const target of targets) {
    const { uri, isSameFile } = targetUriFor(monaco, model, ctx, target)
    if (!isSameFile) {
      rememberTarget(ctx, target, uri)
      if (!monaco.editor.getModel(uri)) {
        previewTargets.push({
          filePath: target.filePath,
          relativePath: target.relativePath,
          uri
        })
      }
    }
    const range: Monaco.IRange = {
      startLineNumber: target.line,
      startColumn: target.column,
      endLineNumber: target.endLine,
      endColumn: target.endColumn
    }
    links.push({ originSelectionRange, uri, range, targetSelectionRange: range })
  }
  if (previewTargets.length > 0) {
    await hydrateCrossFilePreviewModels(
      monaco,
      previewTargets,
      ctx.readCache,
      ctx.host.readFile,
      () => token.isCancellationRequested
    )
  }
  return token.isCancellationRequested ? null : links
}

export async function buildSemanticLocations(
  monaco: typeof Monaco,
  model: Monaco.editor.ITextModel,
  ctx: ResolvedEditorNavContext,
  targets: readonly SemanticNavigationTarget[],
  token: Monaco.CancellationToken
): Promise<Monaco.languages.Location[] | null> {
  const locations: Monaco.languages.Location[] = []
  const previewTargets: { filePath: string; relativePath: string; uri: Monaco.Uri }[] = []
  for (const target of targets) {
    const { uri, isSameFile } = targetUriFor(monaco, model, ctx, target)
    if (!isSameFile) {
      rememberTarget(ctx, target, uri, true)
      previewTargets.push({
        filePath: target.filePath,
        relativePath: target.relativePath,
        uri
      })
    }
    locations.push({
      uri,
      range: {
        startLineNumber: target.line,
        startColumn: target.column,
        endLineNumber: target.endLine,
        endColumn: target.endColumn
      }
    })
  }
  if (previewTargets.length > 0) {
    await hydrateCrossFilePreviewModels(
      monaco,
      previewTargets,
      ctx.readCache,
      ctx.host.readFile,
      () => token.isCancellationRequested
    )
  }
  return token.isCancellationRequested ? null : locations
}

export function reportJavaSemanticOutcome(
  outcome: Extract<JavaSemanticOutcome, { mode: 'semantic' }>,
  kind: JavaNavigationQueryKind
): void {
  recordJavaNavigationQuery(
    {
      kind,
      source: 'semantic',
      count: outcome.targets.length,
      externalTargetsSkipped: outcome.externalTargetsSkipped,
      status: outcome.status
    },
    javaNavigationSessionKey(outcome.ctx)
  )
}

export function reportJavaSyntaxFallback(
  outcome: Extract<JavaSemanticOutcome, { mode: 'fallback' }>,
  kind: JavaNavigationQueryKind,
  count: number
): void {
  recordJavaNavigationQuery(
    {
      kind,
      source: 'syntax',
      count,
      status: outcome.status,
      reason: outcome.error ?? outcome.reason
    },
    javaNavigationSessionKey(outcome.ctx)
  )
}

export function reportJavaSemanticUnavailable(
  outcome: Extract<JavaSemanticOutcome, { mode: 'fallback' }>,
  kind: JavaNavigationQueryKind
): void {
  recordJavaNavigationQuery(
    {
      kind,
      source: 'unavailable',
      count: 0,
      status: outcome.status,
      reason: outcome.error ?? outcome.reason
    },
    javaNavigationSessionKey(outcome.ctx)
  )
}
