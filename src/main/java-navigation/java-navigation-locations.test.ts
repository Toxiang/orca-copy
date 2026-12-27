import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { normalizeJavaNavigationLocations } from './java-navigation-locations'

const roots: string[] = []

function createRoot(): string {
  const root = mkdtempSync(path.join(tmpdir(), 'orca-java-nav-locations-'))
  roots.push(root)
  return root
}

function range(line: number, character: number) {
  return {
    start: { line, character },
    end: { line, character: character + 4 }
  }
}

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true })
  }
})

describe('normalizeJavaNavigationLocations realpath filter', () => {
  it('keeps real in-root targets and drops a root-local junction pointing outside', async () => {
    const root = createRoot()
    const project = path.join(root, 'project')
    const outside = path.join(root, 'outside')
    mkdirSync(project, { recursive: true })
    mkdirSync(outside, { recursive: true })
    const insideFile = path.join(project, 'Inside.java')
    const outsideFile = path.join(outside, 'Outside.java')
    writeFileSync(insideFile, 'class Inside {}\n', 'utf8')
    writeFileSync(outsideFile, 'class Outside {}\n', 'utf8')
    const linkDir = path.join(project, 'linked')
    symlinkSync(outside, linkDir, process.platform === 'win32' ? 'junction' : 'dir')

    const result = await normalizeJavaNavigationLocations(project, [
      { uri: pathToFileURL(insideFile).toString(), range: range(0, 0) },
      {
        uri: pathToFileURL(path.join(linkDir, 'Outside.java')).toString(),
        range: range(0, 0)
      }
    ])

    expect(result.externalTargetsSkipped).toBe(1)
    expect(result.locations).toHaveLength(1)
    expect(result.locations[0]?.relativePath).toBe('Inside.java')
  })
})
