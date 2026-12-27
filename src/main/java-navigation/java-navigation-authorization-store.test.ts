import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { JavaNavigationAuthorizationStore } from './java-navigation-authorization-store'

const roots: string[] = []

function createUserData(): string {
  const root = mkdtempSync(path.join(tmpdir(), 'orca-java-navigation-auth-'))
  roots.push(root)
  return root
}

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true })
  }
})

describe('JavaNavigationAuthorizationStore', () => {
  it('is closed by default and persists only explicit canonical roots', async () => {
    const userData = createUserData()
    const project = path.join(userData, 'workspace', 'java-project')
    const sibling = path.join(userData, 'workspace', 'other-project')
    mkdirSync(project, { recursive: true })
    mkdirSync(sibling, { recursive: true })
    const store = new JavaNavigationAuthorizationStore(userData)

    expect(await store.isAuthorized(project)).toBe(false)
    expect(await store.isAuthorized(sibling)).toBe(false)

    await store.setAuthorized(project, true)

    const authFile = path.join(userData, 'java-navigation', 'authorizations.json')
    expect(existsSync(authFile)).toBe(true)
    expect(existsSync(path.join(project, 'authorizations.json'))).toBe(false)
    expect(await new JavaNavigationAuthorizationStore(userData).isAuthorized(project)).toBe(true)
    expect(await store.isAuthorized(sibling)).toBe(false)
    expect(await store.isAuthorized(path.dirname(project))).toBe(false)
  })

  it('revokes exactly one root and treats corrupt profile records as closed', async () => {
    const userData = createUserData()
    const first = path.join(userData, 'first')
    const second = path.join(userData, 'second')
    mkdirSync(first, { recursive: true })
    mkdirSync(second, { recursive: true })
    const store = new JavaNavigationAuthorizationStore(userData)
    await store.setAuthorized(first, true)
    await store.setAuthorized(second, true)

    await store.setAuthorized(first, false)
    const reloaded = new JavaNavigationAuthorizationStore(userData)
    expect(await reloaded.isAuthorized(first)).toBe(false)
    expect(await reloaded.isAuthorized(second)).toBe(true)

    writeFileSync(
      path.join(userData, 'java-navigation', 'authorizations.json'),
      '{bad json',
      'utf8'
    )
    expect(await reloaded.isAuthorized(second)).toBe(false)
    expect(
      readFileSync(path.join(userData, 'java-navigation', 'authorizations.json'), 'utf8')
    ).toContain('bad json')
  })
})
