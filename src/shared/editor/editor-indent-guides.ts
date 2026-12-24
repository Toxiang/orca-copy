export type EditorIndentGuideMode = 'all' | 'selection' | 'off'

export function resolveEditorIndentGuideMode(value: unknown): EditorIndentGuideMode {
  return value === 'selection' || value === 'off' ? value : 'all'
}
