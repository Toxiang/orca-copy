import type * as Monaco from 'monaco-editor'
import { areSameFilePaths } from './definition-candidate-ranking'
import {
  resolveGrammarForFile,
  SUPPORTED_NAVIGATION_MONACO_LANGUAGES
} from './language-grammar-registry'
import { buildNavigationTargetUri } from './monaco-navigation-context'
import { hydrateCrossFilePreviewModels } from './monaco-navigation-preview-models'
import type { DefinitionSearchHost } from './symbol-definition-resolver'
import { registerNavigationHover } from './monaco-navigation-hover'
import { resolveSymbolReferences } from './symbol-references-resolver'
import { isIdentifierAtPosition } from './navigation-worker-client'
import { MAX_PARSE_BYTES } from './tree-sitter-runtime'
import { registerDocumentSymbolProvider } from './monaco-document-symbol-provider'
import {
  buildSemanticLocationLinks,
  buildSemanticLocations,
  originSelectionRangeForPosition,
  queryJavaSemanticNavigation,
  reportJavaSemanticOutcome,
  reportJavaSemanticUnavailable,
  reportJavaSyntaxFallback
} from './java-semantic-navigation'

export type ResolvedEditorNavContext = {
  worktreeId: string
  worktreePath: string
  filePath: string
  relativePath: string
  runtimeEnvironmentId: string | null
  mode?: 'edit' | 'diff'
  diffSide?: 'original' | 'modified'
  localHost: boolean
  host: DefinitionSearchHost
  readCache: Map<string, string>
}

export type RegisterExtraProvidersDeps = {
  resolveModelNavContext: (model: Monaco.editor.ITextModel) => ResolvedEditorNavContext | null
  rememberCrossFileTarget: (
    uriKey: string,
    target: {
      filePath: string
      relativePath: string
      worktreeId: string
      runtimeEnvironmentId: string | null
      line: number
      column: number
      matchLength: number
    },
    options?: { keepExisting?: boolean }
  ) => void
}

export const STANDALONE_FILE_HOST: DefinitionSearchHost = {
  searchFiles: async () => ({ files: [], totalMatches: 0, truncated: false }),
  readFile: async () => null,
  pathsExist: async (paths) => paths.map(() => false)
}

/** Registers DocumentSymbol (`Cmd+Shift+O`), Reference (`Shift+F12`), and Hover providers. */
export function registerExtraNavigationProviders(
  monaco: typeof Monaco,
  deps: RegisterExtraProvidersDeps
): Monaco.IDisposable[] {
  const languages = [...SUPPORTED_NAVIGATION_MONACO_LANGUAGES]

  const docSymbolDisposable = registerDocumentSymbolProvider(monaco)

  const referenceDisposable = monaco.languages.registerReferenceProvider(languages, {
    async provideReferences(model, position, context, token) {
      if (token.isCancellationRequested) {
        return null
      }
      const semanticOutcome = await queryJavaSemanticNavigation({
        model,
        position,
        token,
        kind: 'references',
        includeDeclaration: context.includeDeclaration
      })
      if (semanticOutcome.mode === 'cancelled') {
        return null
      }
      if (semanticOutcome.mode === 'semantic') {
        const locations = await buildSemanticLocations(
          monaco,
          model,
          semanticOutcome.ctx,
          semanticOutcome.targets,
          token
        )
        if (token.isCancellationRequested || !locations) {
          return null
        }
        reportJavaSemanticOutcome(semanticOutcome, 'references')
        return locations
      }
      const fallback = semanticOutcome.mode === 'fallback' ? semanticOutcome : null
      let fallbackCount = 0
      try {
        if (model.getValueLength() > MAX_PARSE_BYTES) {
          return null
        }
        const word = model.getWordAtPosition(position)
        if (!word?.word) {
          return null
        }
        const ctx = deps.resolveModelNavContext(model)
        const filePath = ctx?.filePath ?? model.uri.path
        const relativePath = ctx?.relativePath ?? model.uri.path
        const languageId = model.getLanguageId()
        const grammar = resolveGrammarForFile(relativePath || filePath, languageId)
        if (!grammar) {
          return null
        }
        const sourceText = model.getValue()
        const isIdent = await isIdentifierAtPosition(
          grammar.id,
          sourceText,
          position.lineNumber,
          position.column
        )
        if (!isIdent || token.isCancellationRequested) {
          return null
        }

        const controller = new AbortController()
        const cancelSub = token.onCancellationRequested(() => controller.abort())
        try {
          const hits = await resolveSymbolReferences(
            {
              worktreePath: ctx?.worktreePath ?? '',
              filePath,
              relativePath,
              languageId,
              sourceText,
              symbolName: word.word,
              includeDeclaration: context.includeDeclaration,
              signal: controller.signal
            },
            ctx?.host ?? STANDALONE_FILE_HOST
          )
          if (token.isCancellationRequested || hits.length === 0) {
            return null
          }

          const crossFilePreviewTargets: {
            filePath: string
            relativePath: string
            uri: Monaco.Uri
          }[] = []
          const locations: Monaco.languages.Location[] = hits.map((hit) => {
            const isSameFile =
              areSameFilePaths(hit.filePath, filePath, ctx?.worktreePath) ||
              areSameFilePaths(hit.relativePath, relativePath, ctx?.worktreePath)
            const targetUri =
              isSameFile || !ctx
                ? model.uri
                : buildNavigationTargetUri(
                    monaco,
                    hit.filePath,
                    ctx.worktreePath,
                    ctx.worktreeId,
                    ctx.runtimeEnvironmentId
                  )
            if (!isSameFile && ctx) {
              deps.rememberCrossFileTarget(
                targetUri.toString(),
                {
                  filePath: hit.filePath,
                  relativePath: hit.relativePath,
                  worktreeId: ctx.worktreeId,
                  runtimeEnvironmentId: ctx.runtimeEnvironmentId,
                  line: hit.line,
                  column: hit.column,
                  matchLength: Math.max(0, hit.endColumn - hit.column)
                },
                { keepExisting: true }
              )
              crossFilePreviewTargets.push({
                filePath: hit.filePath,
                relativePath: hit.relativePath,
                uri: targetUri
              })
            }
            return {
              uri: targetUri,
              range: {
                startLineNumber: hit.line,
                startColumn: hit.column,
                endLineNumber: hit.endLine,
                endColumn: hit.endColumn
              }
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
          fallbackCount = locations.length
          return token.isCancellationRequested ? null : locations
        } finally {
          cancelSub.dispose()
        }
      } finally {
        if (fallback && !token.isCancellationRequested) {
          reportJavaSyntaxFallback(fallback, 'references', fallbackCount)
        }
      }
    }
  })

  const implementationDisposable = monaco.languages.registerImplementationProvider(languages, {
    async provideImplementation(model, position, token) {
      if (token.isCancellationRequested) {
        return null
      }
      const outcome = await queryJavaSemanticNavigation({
        model,
        position,
        token,
        kind: 'implementation'
      })
      if (outcome.mode === 'cancelled') {
        return null
      }
      if (outcome.mode === 'semantic') {
        const links = await buildSemanticLocationLinks(
          monaco,
          model,
          outcome.ctx,
          outcome.targets,
          originSelectionRangeForPosition(model, position),
          token
        )
        if (token.isCancellationRequested || !links) {
          return null
        }
        reportJavaSemanticOutcome(outcome, 'implementation')
        return links
      }
      if (outcome.mode === 'fallback') {
        reportJavaSemanticUnavailable(outcome, 'implementation')
        return []
      }
      return null
    }
  })

  return [
    docSymbolDisposable,
    referenceDisposable,
    implementationDisposable,
    registerNavigationHover(monaco, deps, STANDALONE_FILE_HOST)
  ]
}
