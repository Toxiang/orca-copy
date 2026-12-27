import type * as Monaco from 'monaco-editor'
import { areSameFilePaths } from './definition-candidate-ranking'
import { extractImportSpecifierAtColumn } from './import-path-resolver'
import {
  resolveGrammarForFile,
  SUPPORTED_NAVIGATION_MONACO_LANGUAGES
} from './language-grammar-registry'
import {
  buildNavigationTargetUri,
  getNavigationModelContext,
  getPendingCrossFileTarget,
  registerNavigationModelContext,
  rememberCrossFileTarget,
  resolveModelNavContext,
  type NavigationModelContext
} from './monaco-navigation-context'
import {
  clearPendingNavigationRestore,
  openSameFileNavigationJump
} from './monaco-navigation-history-controller'
import {
  disposeNavigationPreviewModels,
  getNavigationModelInstanceId,
  hydrateCrossFilePreviewModels
} from './monaco-navigation-preview-models'
import { registerAstEditorFeatures } from './monaco-ast-editor-features'
import {
  registerExtraNavigationProviders,
  STANDALONE_FILE_HOST
} from './monaco-navigation-providers'
import { cachedDefinitionPreview, openCrossFileDefinition } from './monaco-cross-file-opener'
import { resolveSymbolDefinitions } from './symbol-definition-resolver'
import { MAX_PARSE_BYTES } from './tree-sitter-runtime'
import {
  buildSemanticLocationLinks,
  originSelectionRangeForPosition,
  queryJavaSemanticNavigation,
  reportJavaSemanticOutcome,
  reportJavaSyntaxFallback
} from './java-semantic-navigation'

export { getNavigationModelContext, registerNavigationModelContext, type NavigationModelContext }

export function installMonacoCodeNavigation(monaco: typeof Monaco): () => void {
  const openerDisposable = monaco.editor.registerEditorOpener({
    openCodeEditor(source, resource, selectionOrPosition) {
      const resourceKey = resource.toString()
      const target = getPendingCrossFileTarget(resourceKey)
      if (target) {
        return openCrossFileDefinition(source, target, selectionOrPosition)
      }
      if (source.getModel()?.uri.toString() === resourceKey) {
        return openSameFileNavigationJump(source, selectionOrPosition)
      }
      return false
    }
  })

  const definitionDisposable = monaco.languages.registerDefinitionProvider(
    [...SUPPORTED_NAVIGATION_MONACO_LANGUAGES],
    {
      async provideDefinition(model, position, token, context?: { isPreview: boolean }) {
        if (token.isCancellationRequested) {
          return null
        }
        // Our Monaco patch distinguishes passive modifier gestures from click, F12 and Peek.
        if (context?.isPreview) {
          if (model.getValueLength() > MAX_PARSE_BYTES) {
            return null
          }
          return cachedDefinitionPreview(model, position)
        }
        const ctx = resolveModelNavContext(model)
        let javaFallback: Extract<
          Awaited<ReturnType<typeof queryJavaSemanticNavigation>>,
          { mode: 'fallback' }
        > | null = null
        if (model.getLanguageId() === 'java') {
          const semanticOutcome = await queryJavaSemanticNavigation({
            model,
            position,
            token,
            kind: 'definition'
          })
          if (semanticOutcome.mode === 'cancelled') {
            return null
          }
          if (semanticOutcome.mode === 'semantic') {
            const links = await buildSemanticLocationLinks(
              monaco,
              model,
              semanticOutcome.ctx,
              semanticOutcome.targets,
              originSelectionRangeForPosition(model, position),
              token
            )
            if (token.isCancellationRequested || !links) {
              return null
            }
            reportJavaSemanticOutcome(semanticOutcome, 'definition')
            return links
          }
          if (semanticOutcome.mode === 'fallback') {
            javaFallback = semanticOutcome
          }
        }
        if (model.getValueLength() > MAX_PARSE_BYTES) {
          return null
        }
        const filePath = ctx?.filePath ?? model.uri.path
        const relativePath = ctx?.relativePath ?? model.uri.path

        const controller = new AbortController()
        const cancelSub = token.onCancellationRequested(() => controller.abort())
        try {
          const lineText = model.getLineContent(position.lineNumber)
          const word = model.getWordAtPosition(position)
          const symbolName = word?.word ?? ''
          const languageId = model.getLanguageId()

          const targets = await resolveSymbolDefinitions(
            {
              worktreePath: ctx?.worktreePath ?? '',
              worktreeId: ctx?.worktreeId,
              runtimeEnvironmentId: ctx?.runtimeEnvironmentId,
              filePath,
              relativePath,
              languageId,
              sourceText: model.getValue(),
              lineText,
              lineNumber: position.lineNumber,
              column: position.column,
              symbolName,
              modelInstanceId: getNavigationModelInstanceId(model),
              contentVersion: model.getVersionId(),
              signal: controller.signal
            },
            ctx?.host ?? STANDALONE_FILE_HOST
          )

          if (token.isCancellationRequested || targets.length === 0) {
            if (javaFallback && !token.isCancellationRequested) {
              reportJavaSyntaxFallback(javaFallback, 'definition', 0)
            }
            return null
          }

          const grammar = resolveGrammarForFile(relativePath || filePath, languageId)
          const importAtCursor =
            grammar && ctx
              ? extractImportSpecifierAtColumn(lineText, position.column, grammar.family, {
                  allowNonRelative: grammar.family === 'ecmascript'
                })
              : null
          const originSelectionRange: Monaco.IRange | undefined = importAtCursor
            ? {
                startLineNumber: position.lineNumber,
                startColumn: importAtCursor.startColumn,
                endLineNumber: position.lineNumber,
                endColumn: importAtCursor.endColumn
              }
            : word
              ? {
                  startLineNumber: position.lineNumber,
                  startColumn: word.startColumn,
                  endLineNumber: position.lineNumber,
                  endColumn: word.endColumn
                }
              : undefined

          const crossFilePreviewTargets: {
            filePath: string
            relativePath: string
            uri: Monaco.Uri
          }[] = []
          const links = targets.map((target): Monaco.languages.LocationLink => {
            const isSameFile =
              areSameFilePaths(target.filePath, filePath, ctx?.worktreePath) ||
              areSameFilePaths(target.relativePath, relativePath, ctx?.worktreePath)
            const targetUri =
              isSameFile || !ctx
                ? model.uri
                : buildNavigationTargetUri(
                    monaco,
                    target.filePath,
                    ctx.worktreePath,
                    ctx.worktreeId,
                    ctx.runtimeEnvironmentId
                  )
            if (!isSameFile && ctx) {
              rememberCrossFileTarget(targetUri.toString(), {
                filePath: target.filePath,
                relativePath: target.relativePath,
                worktreeId: ctx.worktreeId,
                runtimeEnvironmentId: ctx.runtimeEnvironmentId,
                line: target.line,
                column: target.column,
                matchLength:
                  target.line === target.endLine ? Math.max(0, target.endColumn - target.column) : 0
              })
              // Peek resolves locations through Monaco's model registry.
              if (!monaco.editor.getModel(targetUri)) {
                crossFilePreviewTargets.push({
                  filePath: target.filePath,
                  relativePath: target.relativePath,
                  uri: targetUri
                })
              }
            }
            const range: Monaco.IRange = {
              startLineNumber: target.line,
              startColumn: target.column,
              endLineNumber: target.endLine,
              endColumn: target.endColumn
            }
            return {
              originSelectionRange,
              uri: targetUri,
              range,
              targetSelectionRange: range
            }
          })

          if (crossFilePreviewTargets.length > 0 && ctx) {
            await hydrateCrossFilePreviewModels(
              monaco,
              crossFilePreviewTargets,
              ctx.readCache,
              ctx.host.readFile,
              () => token.isCancellationRequested
            )
          }
          if (javaFallback && !token.isCancellationRequested) {
            reportJavaSyntaxFallback(javaFallback, 'definition', links.length)
          }
          return token.isCancellationRequested ? null : links
        } finally {
          cancelSub.dispose()
        }
      }
    }
  )

  const extraDisposables = [
    ...registerExtraNavigationProviders(monaco, {
      resolveModelNavContext,
      rememberCrossFileTarget
    }),
    ...registerAstEditorFeatures(monaco)
  ]

  return () => {
    openerDisposable.dispose()
    definitionDisposable.dispose()
    for (const disposable of extraDisposables) {
      disposable.dispose()
    }
    clearPendingNavigationRestore()
    disposeNavigationPreviewModels()
  }
}
