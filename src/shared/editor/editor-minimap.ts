export const DEFAULT_EDITOR_MINIMAP_WIDTH_PX = 57
export const DEFAULT_DIFF_MINIMAP_WIDTH_PX = 78
export const MIN_MINIMAP_WIDTH_PX = 24
export const MAX_MINIMAP_WIDTH_PX = 200

export type EditorMinimapSettings = {
  editorMinimapEnabled: boolean
  editorMinimapWidthPx?: number
  diffMinimapWidthPx?: number
}

export function resolveMinimapWidthPx(value: number | undefined, defaultWidth: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(MAX_MINIMAP_WIDTH_PX, Math.max(MIN_MINIMAP_WIDTH_PX, Math.round(value)))
    : defaultWidth
}
