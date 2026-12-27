import type * as Monaco from 'monaco-editor'

let activeEditor: Monaco.editor.IStandaloneCodeEditor | null = null

export function registerActiveMonacoEditor(
  editor: Monaco.editor.IStandaloneCodeEditor
): () => void {
  activeEditor = editor
  return () => {
    if (activeEditor === editor) {
      activeEditor = null
    }
  }
}

export function getActiveMonacoCodeEditor(): Monaco.editor.IStandaloneCodeEditor | null {
  return activeEditor
}
