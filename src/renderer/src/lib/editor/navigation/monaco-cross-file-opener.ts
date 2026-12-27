import type * as Monaco from 'monaco-editor'
import { useAppStore } from '@/store/index'
import { detectLanguage } from '../../../../../shared/editor-language/editor-language-detect'
import { lineRevealNeedsSourceView } from '@/components/editor/view-mode/markdown-preview-controls'
import type { PendingCrossFileTarget } from './monaco-navigation-context'
import {
  buildEditorOriginLocation,
  extractTargetCoords,
  recordNavigationHistoryJump
} from './monaco-navigation-history-controller'
import { readCachedSymbols } from './monaco-document-symbol-provider'

export function cachedDefinitionPreview(
  model: Monaco.editor.ITextModel,
  position: Monaco.IPosition
): Monaco.languages.Location[] {
  const symbols = readCachedSymbols(model)
  const word = symbols && model.getWordAtPosition(position)
  if (!symbols || !word) {
    return []
  }
  return symbols
    .filter((symbol) => !symbol.outlineOnly && symbol.name === word.word)
    .map((symbol) => ({ uri: model.uri, range: symbol.selectionRange }))
}

export function openCrossFileDefinition(
  source: Monaco.editor.ICodeEditor,
  target: PendingCrossFileTarget,
  selectionOrPosition?: Monaco.IRange | Monaco.IPosition
): boolean {
  const state = useAppStore.getState()
  const originLocation = buildEditorOriginLocation(source)
  const { line, column, matchLength } = extractTargetCoords(selectionOrPosition, target)

  recordNavigationHistoryJump(originLocation, {
    worktreeId: target.worktreeId,
    filePath: target.filePath,
    relativePath: target.relativePath,
    runtimeEnvironmentId: target.runtimeEnvironmentId,
    line,
    column,
    mode: 'edit'
  })

  const language = detectLanguage(target.relativePath)
  const opened = state.openFile(
    {
      filePath: target.filePath,
      relativePath: target.relativePath,
      worktreeId: target.worktreeId,
      runtimeEnvironmentId: target.runtimeEnvironmentId,
      language,
      mode: 'edit'
    },
    {
      focusEditor: true,
      suppressActiveRuntimeFallback: target.runtimeEnvironmentId === null,
      requireSelectionForResult: true
    }
  )
  const finishReveal = (fileId: string | undefined): void => {
    if (!fileId) {
      return
    }
    if (lineRevealNeedsSourceView(target.filePath, language)) {
      state.setMarkdownViewMode(fileId, 'source')
    }
    state.setPendingEditorReveal({
      fileId,
      filePath: target.filePath,
      line,
      column,
      matchLength,
      lfPosition: true
    })
  }
  if (typeof opened === 'string') {
    finishReveal(opened)
  } else {
    void opened.then(finishReveal)
  }
  return true
}
