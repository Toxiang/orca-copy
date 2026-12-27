import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type {
  JavaNavigationLocation,
  JavaNavigationPosition,
  JavaNavigationRange
} from '../../shared/java-navigation/java-navigation-contract'
import {
  canonicalizeExistingDirectory,
  canonicalizeExistingFile,
  isStrictlyInsideCanonicalRoot
} from './java-navigation-workspace'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isFiniteNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

export function parseJavaNavigationPosition(value: unknown): JavaNavigationPosition | null {
  if (!isRecord(value)) {
    return null
  }
  if (!isFiniteNonNegativeInteger(value.line) || !isFiniteNonNegativeInteger(value.character)) {
    return null
  }
  return { line: value.line, character: value.character }
}

export function parseJavaNavigationRange(value: unknown): JavaNavigationRange | null {
  if (!isRecord(value)) {
    return null
  }
  const start = parseJavaNavigationPosition(value.start)
  const end = parseJavaNavigationPosition(value.end)
  if (!start || !end) {
    return null
  }
  return { start, end }
}

export async function buildJavaNavigationLocation(
  projectRoot: string,
  filePath: string,
  range: JavaNavigationRange
): Promise<JavaNavigationLocation | null> {
  const canonicalRoot =
    (await canonicalizeExistingDirectory(projectRoot)) ?? path.resolve(projectRoot)
  const canonicalFile = await canonicalizeExistingFile(filePath)
  if (!canonicalFile || !isStrictlyInsideCanonicalRoot(canonicalRoot, canonicalFile)) {
    return null
  }
  return {
    filePath: canonicalFile,
    relativePath: path.relative(canonicalRoot, canonicalFile).split(path.sep).join('/'),
    range
  }
}

export async function normalizeJavaNavigationLocations(
  projectRoot: string,
  raw: unknown
): Promise<{
  locations: JavaNavigationLocation[]
  externalTargetsSkipped?: number
}> {
  if (!Array.isArray(raw)) {
    return { locations: [] }
  }
  const canonicalRoot =
    (await canonicalizeExistingDirectory(projectRoot)) ?? path.resolve(projectRoot)
  const locations: JavaNavigationLocation[] = []
  const seen = new Set<string>()
  let externalTargetsSkipped = 0
  for (const item of raw) {
    if (!isRecord(item)) {
      continue
    }
    const isLink = item.targetUri !== undefined
    const rawUri = isLink ? item.targetUri : item.uri
    const rawRange = isLink ? (item.targetSelectionRange ?? item.targetRange) : item.range
    if (typeof rawUri !== 'string') {
      continue
    }
    const range = parseJavaNavigationRange(rawRange)
    if (!range) {
      continue
    }
    let rawFilePath: string
    try {
      rawFilePath = path.resolve(fileURLToPath(rawUri))
    } catch {
      externalTargetsSkipped += 1
      continue
    }
    const canonicalFile = await canonicalizeExistingFile(rawFilePath)
    if (!canonicalFile || !isStrictlyInsideCanonicalRoot(canonicalRoot, canonicalFile)) {
      externalTargetsSkipped += 1
      continue
    }
    const relativePath = path.relative(canonicalRoot, canonicalFile).split(path.sep).join('/')
    const key = `${canonicalFile}:${range.start.line}:${range.start.character}:${range.end.line}:${range.end.character}`
    if (seen.has(key)) {
      continue
    }
    seen.add(key)
    locations.push({ filePath: canonicalFile, relativePath, range })
  }
  locations.sort((a, b) => {
    const fileCompare = a.relativePath.localeCompare(b.relativePath)
    if (fileCompare !== 0) {
      return fileCompare
    }
    return (
      a.range.start.line - b.range.start.line || a.range.start.character - b.range.start.character
    )
  })
  return externalTargetsSkipped > 0 ? { locations, externalTargetsSkipped } : { locations }
}
