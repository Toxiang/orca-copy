import type * as Monaco from 'monaco-editor'
import { installDiffMinimapMarkers } from './diff-minimap-markers'
import { installDiffMinimapPreview } from './diff-minimap-preview'

export function installDiffMinimapFeatures(
  diffEditor: Monaco.editor.IStandaloneDiffEditor,
  monaco: typeof Monaco
): void {
  installDiffMinimapMarkers(diffEditor, monaco)
  installDiffMinimapPreview(diffEditor)
}
