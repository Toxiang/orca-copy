import { useMemo } from 'react'
import type { editor } from 'monaco-editor'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { resolveFileEditorMinimapEnabled } from '../../../../../shared/editor/editor-typography'
import {
  DEFAULT_DIFF_MINIMAP_WIDTH_PX,
  DEFAULT_EDITOR_MINIMAP_WIDTH_PX,
  resolveMinimapWidthPx
} from '../../../../../shared/editor/editor-minimap'

export function useEditorMinimap(surface: 'file' | 'diff'): editor.IEditorMinimapOptions {
  const enabled = useAppStoreKey('settings', resolveFileEditorMinimapEnabled)
  const widthPx = useAppStoreKey('settings', (settings) =>
    surface === 'diff'
      ? resolveMinimapWidthPx(settings?.diffMinimapWidthPx, DEFAULT_DIFF_MINIMAP_WIDTH_PX)
      : resolveMinimapWidthPx(settings?.editorMinimapWidthPx, DEFAULT_EDITOR_MINIMAP_WIDTH_PX)
  )
  return useMemo(() => ({ enabled, widthPx }), [enabled, widthPx])
}
