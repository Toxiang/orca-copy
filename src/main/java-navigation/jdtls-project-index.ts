import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

const SKIPPED_SEARCH_DIRS = new Set([
  '.git',
  '.metadata',
  '.settings',
  '.idea',
  'node_modules',
  'target',
  'build',
  'bin',
  'out'
])

function isJavaSourceName(name: string): boolean {
  return name.endsWith('.java') && name !== 'package-info.java' && name !== 'module-info.java'
}

function classSymbolFromText(text: string, fileName: string): string | null {
  const match = /\b(?:class|interface|enum|record)\s+([\p{L}_$][\p{L}\p{N}_$]*)/u.exec(text)
  if (match?.[1]) {
    return match[1]
  }
  const stem = fileName.replace(/\.java$/, '')
  return stem || null
}

export function findProjectJavaSymbol(root: string): string | null {
  let visited = 0
  const walk = (dir: string, depth: number): string | null => {
    if (depth > 9 || visited > 400) {
      return null
    }
    let entries
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      return null
    }
    for (const entry of entries) {
      const entryName = entry.name
      const entryPath = path.join(dir, entryName)
      if (entry.isDirectory()) {
        if (SKIPPED_SEARCH_DIRS.has(entryName)) {
          continue
        }
        const found = walk(entryPath, depth + 1)
        if (found) {
          return found
        }
        continue
      }
      if (!isJavaSourceName(entryName)) {
        continue
      }
      visited += 1
      try {
        const found = classSymbolFromText(
          readFileSync(entryPath, 'utf8').slice(0, 128 * 1024),
          entryName
        )
        if (found) {
          return found
        }
      } catch {
        // Ignore unreadable files while probing the project index.
      }
    }
    return null
  }
  return walk(root, 0)
}
