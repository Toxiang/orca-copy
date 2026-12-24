import type * as Monaco from 'monaco-editor'

export function installDiffMinimapMarkers(
  diffEditor: Monaco.editor.IStandaloneDiffEditor,
  monaco: typeof Monaco
): void {
  const original = diffEditor.getOriginalEditor()
  const modified = diffEditor.getModifiedEditor()
  const markers = modified.createDecorationsCollection()
  const minimapOption = monaco.editor.EditorOption.minimap
  let enabled = modified.getOption(minimapOption).enabled
  let diffCurrent = true

  const update = (): void => {
    const models = diffEditor.getModel()
    const changes = enabled && diffCurrent && models && diffEditor.getLineChanges()
    if (!models || !changes || changes.length === 0) {
      markers.clear()
      return
    }

    const lineCount = models.modified.getLineCount()
    const originalEmpty = models.original.getValueLength() === 0
    const modifiedEmpty = models.modified.getValueLength() === 0
    const decorations: Monaco.editor.IModelDeltaDecoration[] = []
    for (const change of changes) {
      const deletion = modifiedEmpty || change.modifiedEndLineNumber === 0
      const start = deletion
        ? Math.max(1, Math.min(change.modifiedStartLineNumber, lineCount))
        : change.modifiedStartLineNumber
      const end = deletion ? start : change.modifiedEndLineNumber
      if (start < 1 || end < start || end > lineCount) {
        continue
      }
      const addition = originalEmpty || change.originalEndLineNumber === 0
      decorations.push({
        range: new monaco.Range(start, 1, end, models.modified.getLineMaxColumn(end)),
        options: {
          zIndex: deletion ? 1 : 0,
          minimap: {
            position: monaco.editor.MinimapPosition.Gutter,
            color: { id: deletion ? 'charts.red' : addition ? 'charts.green' : 'charts.yellow' }
          }
        }
      })
    }
    markers.set(decorations)
  }

  const invalidate = (): void => {
    diffCurrent = false
    markers.clear()
  }
  const subscriptions = [
    diffEditor.onDidChangeModel(invalidate),
    original.onDidChangeModelContent(invalidate),
    modified.onDidChangeModelContent(invalidate),
    diffEditor.onDidUpdateDiff(() => {
      diffCurrent = true
      update()
    }),
    modified.onDidChangeConfiguration((event) => {
      if (event.hasChanged(minimapOption)) {
        const nextEnabled = modified.getOption(minimapOption).enabled
        if (enabled !== nextEnabled) {
          enabled = nextEnabled
          update()
        }
      }
    })
  ]
  diffEditor.onDidDispose(() => {
    for (const subscription of subscriptions) {
      subscription.dispose()
    }
  })
  update()
}
