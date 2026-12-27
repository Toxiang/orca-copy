import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type {
  JavaCallHierarchyCall,
  JavaCallHierarchyDirection,
  JavaCallHierarchyItem,
  JavaNavigationLocation
} from '../../shared/java-navigation/java-navigation-contract'
import { buildJavaNavigationLocation, parseJavaNavigationRange } from './java-navigation-locations'
import {
  canonicalizeExistingFile,
  isStrictlyInsideCanonicalRoot
} from './java-navigation-workspace'

const MAX_CACHED_ITEMS = 4096
const MAX_NAME_LENGTH = 1024
const MAX_DETAIL_LENGTH = 2048

type CachedCallHierarchyItem = {
  identityKey: string
  raw: unknown
  item: JavaCallHierarchyItem
}

type NormalizedItemFields = Omit<JavaCallHierarchyItem, 'id'>

type NormalizedCallResult = { external: true } | { call: JavaCallHierarchyCall } | null

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function optionalDetail(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length === 0) {
    return undefined
  }
  return value.length > MAX_DETAIL_LENGTH ? value.slice(0, MAX_DETAIL_LENGTH) : value
}

function positionKey(range: { start: { line: number; character: number } }): string {
  return `${range.start.line}:${range.start.character}`
}

export class JavaCallHierarchyRegistry {
  private readonly projectRoot: string
  private readonly items = new Map<string, CachedCallHierarchyItem>()
  private readonly identities = new Map<string, string>()
  private sequence = 0

  constructor(projectRoot: string) {
    this.projectRoot = projectRoot
  }

  clear(): void {
    this.items.clear()
    this.identities.clear()
  }

  private async normalizeFields(raw: unknown): Promise<NormalizedItemFields | 'external' | null> {
    if (!isRecord(raw)) {
      return null
    }
    if (
      typeof raw.name !== 'string' ||
      raw.name.length === 0 ||
      raw.name.length > MAX_NAME_LENGTH
    ) {
      return null
    }
    if (
      typeof raw.kind !== 'number' ||
      !Number.isInteger(raw.kind) ||
      raw.kind < 0 ||
      typeof raw.uri !== 'string'
    ) {
      return null
    }
    const range = parseJavaNavigationRange(raw.range)
    const selectionRange = parseJavaNavigationRange(raw.selectionRange)
    if (!range || !selectionRange) {
      return null
    }
    let rawFilePath: string
    try {
      rawFilePath = path.resolve(fileURLToPath(raw.uri))
    } catch {
      return 'external'
    }
    const canonicalFile = await canonicalizeExistingFile(rawFilePath)
    if (!canonicalFile || !isStrictlyInsideCanonicalRoot(this.projectRoot, canonicalFile)) {
      return 'external'
    }
    const detail = optionalDetail(raw.detail)
    return {
      name: raw.name,
      ...(detail ? { detail } : {}),
      kind: raw.kind,
      filePath: canonicalFile,
      relativePath: path.relative(this.projectRoot, canonicalFile).split(path.sep).join('/'),
      range,
      selectionRange
    }
  }

  async register(
    raw: unknown
  ): Promise<{ item: JavaCallHierarchyItem } | { external: true } | null> {
    const fields = await this.normalizeFields(raw)
    if (fields === 'external') {
      return { external: true }
    }
    if (!fields) {
      return null
    }
    const identityKey = [
      fields.filePath,
      fields.name,
      fields.kind,
      positionKey(fields.range),
      positionKey(fields.selectionRange)
    ].join('|')
    const existingId = this.identities.get(identityKey)
    const existing = existingId ? this.items.get(existingId) : undefined
    if (existing) {
      existing.raw = raw
      return { item: existing.item }
    }
    this.sequence += 1
    const id = `ch-${this.sequence}`
    const item: JavaCallHierarchyItem = { id, ...fields }
    this.items.set(id, { identityKey, raw, item })
    this.identities.set(identityKey, id)
    if (this.items.size > MAX_CACHED_ITEMS) {
      const oldest = this.items.entries().next().value
      if (oldest) {
        this.items.delete(oldest[0])
        if (this.identities.get(oldest[1].identityKey) === oldest[0]) {
          this.identities.delete(oldest[1].identityKey)
        }
      }
    }
    return { item }
  }

  getItem(itemId: string): { raw: unknown; item: JavaCallHierarchyItem } | null {
    const entry = this.items.get(itemId)
    return entry ? { raw: entry.raw, item: entry.item } : null
  }

  async normalizePrepare(raw: unknown): Promise<{
    roots: JavaCallHierarchyItem[]
    externalTargetsSkipped?: number
  }> {
    const list = Array.isArray(raw) ? raw : raw ? [raw] : []
    const roots: JavaCallHierarchyItem[] = []
    const seen = new Set<string>()
    let externalTargetsSkipped = 0
    for (const value of list) {
      const registered = await this.register(value)
      if (!registered) {
        continue
      }
      if ('external' in registered) {
        externalTargetsSkipped += 1
        continue
      }
      if (!seen.has(registered.item.id)) {
        seen.add(registered.item.id)
        roots.push(registered.item)
      }
    }
    return externalTargetsSkipped > 0 ? { roots, externalTargetsSkipped } : { roots }
  }

  async normalizeCall(
    rawCall: unknown,
    direction: JavaCallHierarchyDirection,
    sourceFilePath?: string
  ): Promise<NormalizedCallResult> {
    if (!isRecord(rawCall)) {
      return null
    }
    const targetRaw = direction === 'incoming' ? rawCall.from : rawCall.to
    const registered = await this.register(targetRaw)
    if (!registered) {
      return null
    }
    if ('external' in registered) {
      return { external: true }
    }
    const siteFile = direction === 'incoming' ? registered.item.filePath : sourceFilePath
    if (!siteFile) {
      return null
    }
    const callSites: JavaNavigationLocation[] = []
    const seen = new Set<string>()
    const ranges = Array.isArray(rawCall.fromRanges) ? rawCall.fromRanges : []
    for (const rawRange of ranges) {
      const range = parseJavaNavigationRange(rawRange)
      if (!range) {
        continue
      }
      const location = await buildJavaNavigationLocation(this.projectRoot, siteFile, range)
      if (!location) {
        continue
      }
      const key = `${location.filePath}:${positionKey(range)}:${range.end.line}:${range.end.character}`
      if (seen.has(key)) {
        continue
      }
      seen.add(key)
      callSites.push(location)
    }
    return { call: { item: registered.item, callSites } }
  }
}
