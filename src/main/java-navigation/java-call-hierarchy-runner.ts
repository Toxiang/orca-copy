import { readFile, stat } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import type {
  JavaCallHierarchyCall,
  JavaCallHierarchyExpandRequest,
  JavaCallHierarchyExpandResult,
  JavaCallHierarchyItem,
  JavaCallHierarchyPrepareRequest,
  JavaCallHierarchyPrepareResult
} from '../../shared/java-navigation/java-navigation-contract'
import type { JavaCallHierarchyRegistry } from './java-call-hierarchy-registry'
import { syncJavaNavigationDocument } from './java-navigation-document-sync'
import { JdtlsRequestCancelledError } from './jdtls-lsp-client'
import type { JavaNavigationQuerySession } from './java-navigation-query'

const READY_TIMEOUT_MS = 45000
const REQUEST_TIMEOUT_MS = 30000
const MAX_SYNC_FILES = 32
const MAX_SYNC_FILE_BYTES = 2 * 1024 * 1024

async function syncMissingCallHierarchyDocuments(
  session: JavaNavigationQuerySession,
  items: readonly JavaCallHierarchyItem[]
): Promise<boolean> {
  const client = session.activeClient()
  if (!client) {
    return false
  }
  const documents = session.documentsMap()
  const seen = new Set<string>()
  let synced = 0
  for (const item of items) {
    if (synced >= MAX_SYNC_FILES) {
      break
    }
    if (seen.has(item.filePath)) {
      continue
    }
    seen.add(item.filePath)
    const uri = pathToFileURL(item.filePath).toString()
    if (documents.has(uri)) {
      continue
    }
    try {
      const stats = await stat(item.filePath)
      if (!stats.isFile() || stats.size > MAX_SYNC_FILE_BYTES) {
        continue
      }
      syncJavaNavigationDocument(client, documents, {
        filePath: item.filePath,
        documentText: await readFile(item.filePath, 'utf8'),
        documentVersion: 1
      })
      synced += 1
    } catch {}
  }
  return synced > 0
}

function prepareParams(request: JavaCallHierarchyPrepareRequest): Record<string, unknown> {
  return {
    textDocument: { uri: pathToFileURL(request.filePath).toString() },
    position: { line: request.position.line, character: request.position.character }
  }
}

export async function runJavaCallHierarchyPrepare(
  session: JavaNavigationQuerySession,
  registry: JavaCallHierarchyRegistry,
  request: JavaCallHierarchyPrepareRequest
): Promise<JavaCallHierarchyPrepareResult> {
  if (session.isClosed()) {
    return { status: session.statusSnapshot(), roots: [], cancelled: true }
  }
  await session.ensure()
  const settled = await session.waitForSettled(READY_TIMEOUT_MS)
  if (session.consumeCancelled(request.requestId)) {
    return { status: session.statusSnapshot(), roots: [], cancelled: true }
  }
  if (settled.state !== 'ready') {
    return { status: session.statusSnapshot(), roots: [] }
  }
  const client = session.activeClient()
  if (!client) {
    return { status: session.statusSnapshot(), roots: [] }
  }
  try {
    syncJavaNavigationDocument(client, session.documentsMap(), request)
  } catch (error) {
    return {
      status: session.statusSnapshot(),
      roots: [],
      error: error instanceof Error ? error.message : 'document sync failed'
    }
  }
  try {
    const params = prepareParams(request)
    const raw = await client.request('textDocument/prepareCallHierarchy', params, {
      timeoutMs: REQUEST_TIMEOUT_MS,
      requestId: request.requestId
    })
    let normalized = await registry.normalizePrepare(raw)
    if (
      normalized.roots.length > 0 &&
      (await syncMissingCallHierarchyDocuments(session, normalized.roots))
    ) {
      if (session.consumeCancelled(request.requestId)) {
        return { status: session.statusSnapshot(), roots: [], cancelled: true }
      }
      const refreshed = await client.request('textDocument/prepareCallHierarchy', params, {
        timeoutMs: REQUEST_TIMEOUT_MS,
        requestId: request.requestId
      })
      normalized = await registry.normalizePrepare(refreshed)
    }
    return { status: session.statusSnapshot(), ...normalized }
  } catch (error) {
    if (error instanceof JdtlsRequestCancelledError) {
      return { status: session.statusSnapshot(), roots: [], cancelled: true }
    }
    return {
      status: session.statusSnapshot(),
      roots: [],
      error: error instanceof Error ? error.message : 'call hierarchy prepare failed'
    }
  }
}

async function normalizeCallList(
  registry: JavaCallHierarchyRegistry,
  request: JavaCallHierarchyExpandRequest,
  cachedFilePath: string,
  source: unknown
): Promise<{ calls: JavaCallHierarchyCall[]; externalTargetsSkipped: number }> {
  const calls: JavaCallHierarchyCall[] = []
  let externalTargetsSkipped = 0
  if (!Array.isArray(source)) {
    return { calls, externalTargetsSkipped }
  }
  for (const rawCall of source) {
    const normalized = await registry.normalizeCall(rawCall, request.direction, cachedFilePath)
    if (!normalized) {
      continue
    }
    if ('external' in normalized) {
      externalTargetsSkipped += 1
      continue
    }
    calls.push(normalized.call)
  }
  return { calls, externalTargetsSkipped }
}

export async function runJavaCallHierarchyExpand(
  session: JavaNavigationQuerySession,
  registry: JavaCallHierarchyRegistry,
  request: JavaCallHierarchyExpandRequest
): Promise<JavaCallHierarchyExpandResult> {
  if (session.isClosed()) {
    return { status: session.statusSnapshot(), calls: [], cancelled: true }
  }
  if (session.consumeCancelled(request.requestId)) {
    return { status: session.statusSnapshot(), calls: [], cancelled: true }
  }
  await session.ensure()
  const settled = await session.waitForSettled(READY_TIMEOUT_MS)
  if (session.consumeCancelled(request.requestId)) {
    return { status: session.statusSnapshot(), calls: [], cancelled: true }
  }
  if (settled.state !== 'ready') {
    return { status: session.statusSnapshot(), calls: [] }
  }
  const client = session.activeClient()
  if (!client) {
    return { status: session.statusSnapshot(), calls: [] }
  }
  const cached = registry.getItem(request.itemId)
  if (!cached) {
    return {
      status: session.statusSnapshot(),
      calls: [],
      error: 'stale-call-hierarchy-item'
    }
  }
  const method =
    request.direction === 'incoming' ? 'callHierarchy/incomingCalls' : 'callHierarchy/outgoingCalls'
  try {
    const raw = await client.request(
      method,
      { item: cached.raw },
      { timeoutMs: REQUEST_TIMEOUT_MS, requestId: request.requestId }
    )
    let normalized = await normalizeCallList(registry, request, cached.item.filePath, raw)
    if (
      normalized.calls.length > 0 &&
      (await syncMissingCallHierarchyDocuments(
        session,
        normalized.calls.map((call) => call.item)
      ))
    ) {
      if (session.consumeCancelled(request.requestId)) {
        return { status: session.statusSnapshot(), calls: [], cancelled: true }
      }
      const refreshed = await client.request(
        method,
        { item: cached.raw },
        { timeoutMs: REQUEST_TIMEOUT_MS, requestId: request.requestId }
      )
      normalized = await normalizeCallList(registry, request, cached.item.filePath, refreshed)
    }
    const { calls, externalTargetsSkipped } = normalized
    return {
      status: session.statusSnapshot(),
      calls,
      ...(externalTargetsSkipped > 0 ? { externalTargetsSkipped } : {})
    }
  } catch (error) {
    if (error instanceof JdtlsRequestCancelledError) {
      return { status: session.statusSnapshot(), calls: [], cancelled: true }
    }
    return {
      status: session.statusSnapshot(),
      calls: [],
      error: error instanceof Error ? error.message : 'call hierarchy expand failed'
    }
  }
}
