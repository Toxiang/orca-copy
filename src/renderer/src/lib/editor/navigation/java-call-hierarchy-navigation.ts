import type { JavaNavigationRange } from '../../../../../shared/java-navigation/java-navigation-contract'
import { useAppStore } from '@/store/index'
import { lineRevealNeedsSourceView } from '@/components/editor/view-mode/markdown-preview-controls'
import { detectLanguage } from '../../../../../shared/editor-language/editor-language-detect'
import { getActiveMonacoCodeEditor } from './active-monaco-editor'
import { areSameFilePaths } from './definition-candidate-ranking'
import {
  buildEditorOriginLocation,
  openSameFileNavigationJump,
  recordNavigationHistoryJump
} from './monaco-navigation-history-controller'
import { getNavigationModelContext } from './monaco-navigation-context'

export type JavaCallHierarchyNavigationContext = {
  worktreeId: string
  runtimeEnvironmentId: string | null
}

export function openJavaCallHierarchyLocation(
  context: JavaCallHierarchyNavigationContext,
  target: { filePath: string; relativePath: string; range: JavaNavigationRange }
): void {
  const line = target.range.start.line + 1
  const column = target.range.start.character + 1
  const endLine = target.range.end.line + 1
  const endColumn = target.range.end.character + 1
  if (line < 1 || column < 1 || endLine < line || endColumn < 1) {
    return
  }
  const sourceEditor = getActiveMonacoCodeEditor()
  const sourceModel = sourceEditor?.getModel()
  const sourceContext = sourceModel ? getNavigationModelContext(sourceModel.uri.toString()) : null
  if (
    sourceEditor &&
    sourceContext &&
    sourceContext.worktreeId === context.worktreeId &&
    areSameFilePaths(sourceContext.filePath, target.filePath)
  ) {
    if (openSameFileNavigationJump(sourceEditor, { lineNumber: line, column })) {
      return
    }
  }
  const origin = sourceEditor ? buildEditorOriginLocation(sourceEditor) : null
  recordNavigationHistoryJump(origin, {
    worktreeId: context.worktreeId,
    filePath: target.filePath,
    relativePath: target.relativePath,
    runtimeEnvironmentId: context.runtimeEnvironmentId,
    line,
    column,
    mode: 'edit'
  })
  const state = useAppStore.getState()
  const language = detectLanguage(target.relativePath)
  const opened = state.openFile(
    {
      filePath: target.filePath,
      relativePath: target.relativePath,
      worktreeId: context.worktreeId,
      runtimeEnvironmentId: context.runtimeEnvironmentId,
      language,
      mode: 'edit'
    },
    {
      focusEditor: true,
      suppressActiveRuntimeFallback: context.runtimeEnvironmentId === null,
      requireSelectionForResult: true
    }
  )
  const reveal = (fileId: string | undefined): void => {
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
      matchLength: line === endLine ? Math.max(0, endColumn - column) : 0,
      lfPosition: true
    })
  }
  if (typeof opened === 'string') {
    reveal(opened)
  } else {
    void opened.then(reveal)
  }
}
