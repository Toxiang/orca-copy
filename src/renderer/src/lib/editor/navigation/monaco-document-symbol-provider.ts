import type * as Monaco from 'monaco-editor'
import { createTimedLruCache } from './definition-candidate-ranking'
import {
  resolveGrammarForFile,
  SUPPORTED_NAVIGATION_MONACO_LANGUAGES
} from './language-grammar-registry'
import { getNavigationModelInstanceId } from './monaco-navigation-preview-models'
import { findAllDefinitionsInText } from './navigation-worker-client'
import type { DocumentSymbolKindName } from './tree-sitter-document-queries'
import { MAX_PARSE_BYTES } from './tree-sitter-runtime'

type CachedDocumentSymbol = Monaco.languages.DocumentSymbol & { outlineOnly: boolean }

const docSymbolCache = createTimedLruCache<CachedDocumentSymbol[]>(16, 60_000)

function documentSymbolKey(model: Monaco.editor.ITextModel): string {
  return `${getNavigationModelInstanceId(model)}:${model.getVersionId()}:${model.getLanguageId()}`
}

export function readCachedSymbols(model: Monaco.editor.ITextModel) {
  return docSymbolCache.get(documentSymbolKey(model))
}

function toMonacoSymbolKind(
  monaco: typeof Monaco,
  kind: DocumentSymbolKindName
): Monaco.languages.SymbolKind {
  const map: Record<DocumentSymbolKindName, Monaco.languages.SymbolKind> = {
    function: monaco.languages.SymbolKind.Function,
    method: monaco.languages.SymbolKind.Method,
    class: monaco.languages.SymbolKind.Class,
    interface: monaco.languages.SymbolKind.Interface,
    enum: monaco.languages.SymbolKind.Enum,
    struct: monaco.languages.SymbolKind.Struct,
    type: monaco.languages.SymbolKind.TypeParameter,
    module: monaco.languages.SymbolKind.Module,
    property: monaco.languages.SymbolKind.Property,
    constant: monaco.languages.SymbolKind.Constant,
    variable: monaco.languages.SymbolKind.Variable
  }
  return map[kind]
}

export function registerDocumentSymbolProvider(monaco: typeof Monaco): Monaco.IDisposable {
  const languages = [...SUPPORTED_NAVIGATION_MONACO_LANGUAGES]
  return monaco.languages.registerDocumentSymbolProvider(languages, {
    async provideDocumentSymbols(model, token) {
      if (model.getValueLength() > MAX_PARSE_BYTES) {
        return []
      }
      const grammar = resolveGrammarForFile(model.uri.path, model.getLanguageId())
      if (!grammar || token.isCancellationRequested) {
        return []
      }
      const cacheKey = documentSymbolKey(model)
      const cached = docSymbolCache.get(cacheKey)
      if (cached) {
        return cached
      }
      const items = await findAllDefinitionsInText(grammar.id, model.getValue())
      if (token.isCancellationRequested) {
        return []
      }
      const symbols = items.map((item): CachedDocumentSymbol => {
        const selectionRange: Monaco.IRange = {
          startLineNumber: item.line,
          startColumn: item.column,
          endLineNumber: item.endLine,
          endColumn: item.endColumn
        }
        const range: Monaco.IRange = {
          startLineNumber: Math.min(item.rangeStartLine, selectionRange.startLineNumber),
          startColumn:
            item.rangeStartLine < selectionRange.startLineNumber
              ? item.rangeStartColumn
              : Math.min(item.rangeStartColumn, selectionRange.startColumn),
          endLineNumber: Math.max(item.rangeEndLine, selectionRange.endLineNumber),
          endColumn:
            item.rangeEndLine > selectionRange.endLineNumber
              ? item.rangeEndColumn
              : Math.max(item.rangeEndColumn, selectionRange.endColumn)
        }
        return {
          name: item.name,
          detail: '',
          kind: toMonacoSymbolKind(monaco, item.kind),
          tags: [],
          range,
          selectionRange,
          outlineOnly: item.outlineOnly
        }
      })
      docSymbolCache.set(cacheKey, symbols)
      return symbols
    }
  })
}
