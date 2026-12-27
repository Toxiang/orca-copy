import { pathToFileURL } from 'node:url'
import type {
  JavaNavigationQueryRequest,
  JavaNavigationQueryResult,
  JavaNavigationStatus
} from '../../shared/java-navigation/java-navigation-contract'
import { JdtlsRequestCancelledError, type JdtlsProcess } from './jdtls-lsp-client'
import { syncJavaNavigationDocument } from './java-navigation-document-sync'
import { normalizeJavaNavigationLocations } from './java-navigation-locations'

const QUERY_READY_TIMEOUT_MS = 45000
const QUERY_TIMEOUT_MS = 30000

export type JavaNavigationQuerySession = {
  isClosed: () => boolean
  ensure: () => Promise<JavaNavigationStatus>
  waitForSettled: (timeoutMs: number) => Promise<JavaNavigationStatus>
  statusSnapshot: () => JavaNavigationStatus
  activeClient: () => JdtlsProcess | null
  consumeCancelled: (requestId: string) => boolean
  documentsMap: () => Map<string, { version: number; text: string }>
}

function lspRequestFor(request: JavaNavigationQueryRequest): {
  method: string
  params: Record<string, unknown>
} {
  const baseParams = {
    textDocument: { uri: pathToFileURL(request.filePath).toString() },
    position: { line: request.position.line, character: request.position.character }
  }
  if (request.kind === 'definition') {
    return { method: 'textDocument/definition', params: baseParams }
  }
  if (request.kind === 'implementation') {
    return { method: 'textDocument/implementation', params: baseParams }
  }
  return {
    method: 'textDocument/references',
    params: {
      ...baseParams,
      context: { includeDeclaration: request.includeDeclaration !== false }
    }
  }
}

export async function runJavaNavigationQuery(
  session: JavaNavigationQuerySession,
  request: JavaNavigationQueryRequest
): Promise<JavaNavigationQueryResult> {
  if (session.isClosed()) {
    return { status: session.statusSnapshot(), locations: [], cancelled: true }
  }
  await session.ensure()
  const settled = await session.waitForSettled(QUERY_READY_TIMEOUT_MS)
  if (session.consumeCancelled(request.requestId)) {
    return { status: session.statusSnapshot(), locations: [], cancelled: true }
  }
  if (settled.state !== 'ready') {
    return { status: session.statusSnapshot(), locations: [] }
  }
  const client = session.activeClient()
  if (!client) {
    return { status: session.statusSnapshot(), locations: [] }
  }
  try {
    syncJavaNavigationDocument(client, session.documentsMap(), request)
  } catch (error) {
    return {
      status: session.statusSnapshot(),
      locations: [],
      error: error instanceof Error ? error.message : 'document sync failed'
    }
  }
  const lsp = lspRequestFor(request)
  try {
    const raw = await client.request(lsp.method, lsp.params, {
      timeoutMs: QUERY_TIMEOUT_MS,
      requestId: request.requestId
    })
    const normalized = await normalizeJavaNavigationLocations(request.projectRoot, raw)
    return {
      status: session.statusSnapshot(),
      ...normalized
    }
  } catch (error) {
    if (error instanceof JdtlsRequestCancelledError) {
      return { status: session.statusSnapshot(), locations: [], cancelled: true }
    }
    return {
      status: session.statusSnapshot(),
      locations: [],
      error: error instanceof Error ? error.message : 'Java navigation query failed'
    }
  }
}
