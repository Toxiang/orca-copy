import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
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
  private writeQueue: Promise<void> = Promise.resolve()

  constructor(userData: string) {
    this.filePath = path.join(userData, 'java-navigation', 'authorizations.json')
  }

  private rootKey(root: string): string {
    const resolved = path.resolve(root)
    return process.platform === 'win32' ? resolved.toLowerCase() : resolved
  }

  private async readEntries(): Promise<JavaNavigationAuthorizationEntry[]> {
    let parsed: unknown
    try {
      parsed = JSON.parse(await readFile(this.filePath, 'utf8'))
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

  private async writeEntries(entries: JavaNavigationAuthorizationEntry[]): Promise<void> {
    await mkdir(path.dirname(this.filePath), { recursive: true })
    const payload: StoredAuthorizationFile = { version: 1, projects: entries }
    const tempPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`
    await writeFile(tempPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
    try {
      await rename(tempPath, this.filePath)
    } catch {
      await unlink(this.filePath).catch(() => {})
      await rename(tempPath, this.filePath)
    }
  }

  private enqueueMutation<T>(operation: () => Promise<T>): Promise<T> {
    const next = this.writeQueue.then(operation, operation)
    this.writeQueue = next.then(
      () => undefined,
      () => undefined
    )
    return next
  }

  async isAuthorized(canonicalRoot: string): Promise<boolean> {
    const key = this.rootKey(canonicalRoot)
    const entries = await this.readEntries()
    return entries.some((entry) => this.rootKey(entry.root) === key)
  }

  async listAuthorizedRoots(): Promise<string[]> {
    const entries = await this.readEntries()
    return entries.map((entry) => entry.root)
  }

  async setAuthorized(canonicalRoot: string, authorized: boolean): Promise<void> {
    await this.enqueueMutation(async () => {
      const root = path.resolve(canonicalRoot)
      const key = this.rootKey(root)
      const entries = (await this.readEntries()).filter((entry) => this.rootKey(entry.root) !== key)
      if (authorized) {
        entries.push({ root, authorizedAt: new Date().toISOString() })
      }
      await this.writeEntries(entries)
    })
  }

  async removeAuthorized(canonicalRoots: readonly string[]): Promise<void> {
    if (canonicalRoots.length === 0) {
      return
    }
    await this.enqueueMutation(async () => {
      const keys = new Set(canonicalRoots.map((root) => this.rootKey(root)))
      const current = await this.readEntries()
      const remaining = current.filter((entry) => !keys.has(this.rootKey(entry.root)))
      if (remaining.length !== current.length) {
        await this.writeEntries(remaining)
      }
    })
  }
}
