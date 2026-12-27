import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import path from 'node:path'

export type JavaNavigationAuthorizationEntry = {
  root: string
  authorizedAt: string
}

type StoredAuthorizationFile = {
  version: 1
  projects: JavaNavigationAuthorizationEntry[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export class JavaNavigationAuthorizationStore {
  private readonly filePath: string

  constructor(userData: string) {
    this.filePath = path.join(userData, 'java-navigation', 'authorizations.json')
  }

  private rootKey(root: string): string {
    const resolved = path.resolve(root)
    return process.platform === 'win32' ? resolved.toLowerCase() : resolved
  }

  private readEntries(): JavaNavigationAuthorizationEntry[] {
    let parsed: unknown
    try {
      parsed = JSON.parse(readFileSync(this.filePath, 'utf8'))
    } catch {
      return []
    }
    if (!isRecord(parsed) || parsed.version !== 1 || !Array.isArray(parsed.projects)) {
      return []
    }
    const seen = new Set<string>()
    const entries: JavaNavigationAuthorizationEntry[] = []
    for (const item of parsed.projects) {
      if (!isRecord(item) || typeof item.root !== 'string' || !path.isAbsolute(item.root)) {
        continue
      }
      const root = path.resolve(item.root)
      const key = this.rootKey(root)
      if (seen.has(key)) {
        continue
      }
      seen.add(key)
      entries.push({
        root,
        authorizedAt: typeof item.authorizedAt === 'string' ? item.authorizedAt : ''
      })
    }
    return entries
  }

  private writeEntries(entries: JavaNavigationAuthorizationEntry[]): void {
    mkdirSync(path.dirname(this.filePath), { recursive: true })
    const payload: StoredAuthorizationFile = { version: 1, projects: entries }
    const tempPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`
    writeFileSync(tempPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
    try {
      renameSync(tempPath, this.filePath)
    } catch {
      try {
        unlinkSync(this.filePath)
      } catch {}
      renameSync(tempPath, this.filePath)
    }
  }

  isAuthorized(canonicalRoot: string): boolean {
    const key = this.rootKey(canonicalRoot)
    return this.readEntries().some((entry) => this.rootKey(entry.root) === key)
  }

  listAuthorizedRoots(): string[] {
    return this.readEntries().map((entry) => entry.root)
  }

  setAuthorized(canonicalRoot: string, authorized: boolean): void {
    const root = path.resolve(canonicalRoot)
    const key = this.rootKey(root)
    const entries = this.readEntries().filter((entry) => this.rootKey(entry.root) !== key)
    if (authorized) {
      entries.push({ root, authorizedAt: new Date().toISOString() })
    }
    this.writeEntries(entries)
  }

  removeAuthorized(canonicalRoots: readonly string[]): void {
    if (canonicalRoots.length === 0) {
      return
    }
    const keys = new Set(canonicalRoots.map((root) => this.rootKey(root)))
    const current = this.readEntries()
    const remaining = current.filter((entry) => !keys.has(this.rootKey(entry.root)))
    if (remaining.length !== current.length) {
      this.writeEntries(remaining)
    }
  }
}
