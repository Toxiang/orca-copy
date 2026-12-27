import { pathToFileURL } from 'node:url'
import type { JdtlsProcess } from './jdtls-lsp-client'

export type JavaNavigationDocumentInput = {
  filePath: string
  documentText: string
  documentVersion: number
}

export function syncJavaNavigationDocument(
  client: JdtlsProcess,
  documents: Map<string, { version: number; text: string }>,
  request: JavaNavigationDocumentInput
): void {
  const uri = pathToFileURL(request.filePath).toString()
  const previous = documents.get(uri)
  const documentVersion = Math.max(
    1,
    Number.isFinite(request.documentVersion) ? Math.floor(request.documentVersion) : 1
  )
  if (!previous) {
    client.notify('textDocument/didOpen', {
      textDocument: {
        uri,
        languageId: 'java',
        version: documentVersion,
        text: request.documentText
      }
    })
    documents.set(uri, { version: documentVersion, text: request.documentText })
    return
  }
  if (previous.text === request.documentText) {
    return
  }
  const nextVersion = Math.max(previous.version + 1, documentVersion)
  client.notify('textDocument/didChange', {
    textDocument: { uri, version: nextVersion },
    contentChanges: [{ text: request.documentText }]
  })
  documents.set(uri, { version: nextVersion, text: request.documentText })
}
