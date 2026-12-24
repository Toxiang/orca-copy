import { useMemo } from 'react'
import type { editor } from 'monaco-editor'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { monacoTypographyOptions } from '@/lib/editor/appearance/editor-typography'
import { useEditorMinimap } from '@/lib/editor/appearance/use-editor-minimap'
import { isLinuxUserAgent } from '../../../app-shell/platform/user-agent-platform'
import { MAX_TOKENIZATION_LINE_LENGTH } from '@/lib/monaco-languages/monarch-embed-entry-budget'
import { buildFileEditorWordWrapOptions } from './file-editor-word-wrap-options'
import { monacoFindOptions } from './monaco-find-options'
import { buildEditorUnicodeHighlightOptions } from './editor-unicode-highlight-options'
import { resolveEditorIndentGuideMode } from '../../../../../shared/editor/editor-indent-guides'
import { PLUGIN_SYNTAX_EDITOR_OPTIONS } from '@/lib/monaco-languages/plugin-syntax-editor-options'
import { MONACO_TOP_PADDING } from './monaco-surface-insets'

type FileEditorOptions = {
  language: string
  readOnly: boolean
  autoHeight: boolean
  autoHeightUsesInternalScroll: boolean
  passiveMirror: boolean
  typographyOptions: ReturnType<typeof monacoTypographyOptions>
}

export function useFileEditorOptions({
  language,
  readOnly,
  autoHeight,
  autoHeightUsesInternalScroll,
  passiveMirror,
  typographyOptions
}: FileEditorOptions): editor.IStandaloneEditorConstructionOptions {
  const editorWordWrap = useAppStoreKey('settings', (s) => s?.editorWordWrap)
  const minimap = useEditorMinimap('file')
  const indentGuideMode = useAppStoreKey('settings', (s) =>
    resolveEditorIndentGuideMode(s?.editorIndentGuides)
  )
  const indentation =
    autoHeight || passiveMirror || indentGuideMode === 'all'
      ? true
      : indentGuideMode === 'selection'
        ? ('selection' as const)
        : false
  const selectionClipboard = useAppStoreKey(
    'settings',
    (settings) => settings?.primarySelectionMiddleClickPaste ?? isLinuxUserAgent()
  )

  // Memoize options so @monaco-editor/react does not call editor.updateOptions() on every keystroke.
  return useMemo(
    () => ({
      dropIntoEditor: { enabled: false },
      // This global option also affects diff and Peek; it is defense in depth, not protection from Monarch embedding recursion below the cap.
      maxTokenizationLineLength: MAX_TOKENIZATION_LINE_LENGTH,
      minimap,
      guides: { indentation },
      scrollBeyondLastLine: false,
      ...PLUGIN_SYNTAX_EDITOR_OPTIONS,
      ...buildFileEditorWordWrapOptions(editorWordWrap),
      ...typographyOptions,
      lineNumbers: 'on' as const,
      renderLineHighlight: 'line' as const,
      automaticLayout: true,
      unicodeHighlight: buildEditorUnicodeHighlightOptions(language),
      tabSize: 2,
      readOnly,
      linkedEditing: !readOnly,
      scrollbar: autoHeight
        ? {
            vertical: autoHeightUsesInternalScroll ? ('auto' as const) : ('hidden' as const),
            handleMouseWheel: autoHeightUsesInternalScroll
          }
        : undefined,
      smoothScrolling: true,
      cursorSmoothCaretAnimation: 'off' as const,
      padding: autoHeight ? { top: 0 } : MONACO_TOP_PADDING,
      find: monacoFindOptions,
      // Monaco owns rendered lines, so its selection clipboard must enforce the app opt-out independently of the global DOM hook.
      selectionClipboard
    }),
    [
      autoHeight,
      autoHeightUsesInternalScroll,
      editorWordWrap,
      indentation,
      language,
      minimap,
      readOnly,
      selectionClipboard,
      typographyOptions
    ]
  )
}
