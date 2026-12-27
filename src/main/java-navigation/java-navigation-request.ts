import path from 'node:path'
import type {
  JavaCallHierarchyDirection,
  JavaNavigationPosition,
  JavaNavigationQueryKind,
  JavaNavigationSessionArgs
} from '../../shared/java-navigation/java-navigation-contract'

const MAX_DOCUMENT_BYTES = 2 * 1024 * 1024
const MAX_IDENTIFIER_LENGTH = 240
const QUERY_KINDS = new Set<JavaNavigationQueryKind>(['definition', 'implementation', 'references'])

export type ParsedSession = JavaNavigationSessionArgs & {
  hostId: string
  hostSupported: boolean
  normalizedRoot: string
}

type ParsedDocumentFields = {
  requestId: string
  filePath: string
  relativePath: string
  languageId: string
  documentText: string
  documentVersion: number
  position: JavaNavigationPosition
}

export type ParsedJavaNavigationQuery = ParsedDocumentFields & {
  session: ParsedSession
  kind: JavaNavigationQueryKind
  includeDeclaration: boolean
}

export type ParsedJavaCallHierarchyPrepare = ParsedDocumentFields & {
  session: ParsedSession
}

export type ParsedJavaCallHierarchyExpand = {
  session: ParsedSession
  requestId: string
  itemId: string
  direction: JavaCallHierarchyDirection
}

export type ParsedJavaNavigationAuthorization = {
  session: ParsedSession
  authorized: boolean
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function requireString(value: unknown, name: string): string {
  if (typeof value !== 'string' || value.length === 0 || value.length > MAX_IDENTIFIER_LENGTH) {
    throw new Error(`Invalid ${name}`)
  }
  return value
}

function normalizeRoot(raw: unknown): string {
  const value = requireString(raw, 'projectRoot')
  if (value.includes('\0') || !path.isAbsolute(value)) {
    throw new Error('Invalid projectRoot')
  }
  return path.resolve(value)
}

export function parseSessionArgs(raw: unknown): ParsedSession {
  if (!isRecord(raw)) {
    throw new Error('Invalid Java navigation request')
  }
  const worktreeId = requireString(raw.worktreeId, 'worktreeId')
  const normalizedRoot = normalizeRoot(raw.projectRoot)
  const executionHost = raw.executionHostId
  const runtimeEnv = raw.runtimeEnvironmentId
  const hostSupported =
    (executionHost === undefined || executionHost === null || executionHost === 'local') &&
    (runtimeEnv === undefined || runtimeEnv === null || runtimeEnv === 'local')
  const hostId = hostSupported
    ? 'local'
    : `remote:${String(executionHost ?? '')}:${String(runtimeEnv ?? '')}`
  return {
    worktreeId,
    projectRoot: normalizedRoot,
    executionHostId: hostSupported ? 'local' : String(executionHost ?? ''),
    runtimeEnvironmentId: runtimeEnv === undefined ? undefined : String(runtimeEnv ?? ''),
    hostId,
    hostSupported,
    normalizedRoot
  }
}

function parseDocumentFields(raw: unknown): ParsedDocumentFields {
  if (!isRecord(raw)) {
    throw new Error('Invalid Java navigation request')
  }
  const requestId = requireString(raw.requestId, 'requestId')
  const filePathValue = requireString(raw.filePath, 'filePath')
  if (filePathValue.includes('\0') || !path.isAbsolute(filePathValue)) {
    throw new Error('Invalid filePath')
  }
  const relativePath = requireString(raw.relativePath, 'relativePath')
  const languageId = requireString(raw.languageId, 'languageId')
  if (languageId !== 'java') {
    throw new Error('Only Java navigation is supported')
  }
  if (typeof raw.documentText !== 'string') {
    throw new Error('Invalid documentText')
  }
  if (Buffer.byteLength(raw.documentText, 'utf8') > MAX_DOCUMENT_BYTES) {
    throw new Error('Java document is too large')
  }
  if (
    typeof raw.documentVersion !== 'number' ||
    !Number.isFinite(raw.documentVersion) ||
    raw.documentVersion < 0
  ) {
    throw new Error('Invalid documentVersion')
  }
  if (!isRecord(raw.position)) {
    throw new Error('Invalid position')
  }
  const line = raw.position.line
  const character = raw.position.character
  if (
    typeof line !== 'number' ||
    !Number.isInteger(line) ||
    line < 0 ||
    typeof character !== 'number' ||
    !Number.isInteger(character) ||
    character < 0
  ) {
    throw new Error('Invalid position')
  }
  return {
    requestId,
    filePath: path.resolve(filePathValue),
    relativePath,
    languageId,
    documentText: raw.documentText,
    documentVersion: Math.floor(raw.documentVersion),
    position: { line, character }
  }
}

export function parseQueryRequest(raw: unknown): ParsedJavaNavigationQuery {
  const session = parseSessionArgs(raw)
  const fields = parseDocumentFields(raw)
  if (!isRecord(raw)) {
    throw new Error('Invalid Java navigation query')
  }
  if (typeof raw.kind !== 'string' || !QUERY_KINDS.has(raw.kind as JavaNavigationQueryKind)) {
    throw new Error('Invalid navigation kind')
  }
  return {
    session,
    ...fields,
    kind: raw.kind as JavaNavigationQueryKind,
    includeDeclaration: raw.includeDeclaration === true
  }
}

export function parseCallHierarchyPrepareRequest(raw: unknown): ParsedJavaCallHierarchyPrepare {
  const session = parseSessionArgs(raw)
  return { session, ...parseDocumentFields(raw) }
}

export function parseCallHierarchyExpandRequest(raw: unknown): ParsedJavaCallHierarchyExpand {
  const session = parseSessionArgs(raw)
  if (!isRecord(raw)) {
    throw new Error('Invalid call hierarchy request')
  }
  const direction = raw.direction
  if (direction !== 'incoming' && direction !== 'outgoing') {
    throw new Error('Invalid call hierarchy direction')
  }
  return {
    session,
    requestId: requireString(raw.requestId, 'requestId'),
    itemId: requireString(raw.itemId, 'itemId'),
    direction
  }
}

export function parseAuthorizationRequest(raw: unknown): ParsedJavaNavigationAuthorization {
  if (!isRecord(raw) || typeof raw.authorized !== 'boolean') {
    throw new Error('Invalid Java navigation authorization request')
  }
  return { session: parseSessionArgs(raw), authorized: raw.authorized }
}

export function parseRequestId(raw: unknown): string {
  if (!isRecord(raw)) {
    throw new Error('Invalid cancel request')
  }
  return requireString(raw.requestId, 'requestId')
}
