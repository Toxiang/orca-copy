import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { resolveJdtlsInstallation } from './jdtls-environment'

const roots: string[] = []

function createRoot(): string {
  const root = mkdtempSync(path.join(tmpdir(), 'orca-jdtls-env-'))
  roots.push(root)
  return root
}

afterEach(() => {
  vi.unstubAllEnvs()
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true })
  }
})

describe('bundled JDT LS resolution', () => {
  it('resolves packaged JDT LS only from resources/java-navigation and ignores environment/dev fallbacks', async () => {
    const root = createRoot()
    const resources = path.join(root, 'resources')
    const bundled = path.join(resources, 'java-navigation', 'jdtls')
    const plugins = path.join(bundled, 'plugins')
    mkdirSync(plugins, { recursive: true })
    mkdirSync(path.join(bundled, 'config_win'), { recursive: true })
    writeFileSync(path.join(plugins, 'org.eclipse.equinox.launcher_1.7.100.jar'), '')
    writeFileSync(path.join(plugins, 'org.eclipse.jdt.ls.core_1.58.0.202604151538.jar'), '')
    const devHome = path.join(root, 'dev-jdtls')
    mkdirSync(path.join(devHome, 'plugins'), { recursive: true })
    mkdirSync(path.join(devHome, 'config_win'), { recursive: true })
    writeFileSync(path.join(devHome, 'plugins', 'org.eclipse.equinox.launcher_1.0.0.jar'), '')
    writeFileSync(path.join(devHome, 'plugins', 'org.eclipse.jdt.ls.core_9.9.9.jar'), '')
    vi.stubEnv('ORCA_JDTLS_HOME', devHome)
    const appAsar = path.join(resources, 'app.asar')
    writeFileSync(appAsar, '')
    const options = {
      appPath: appAsar,
      userData: path.join(root, 'userData'),
      isPackaged: true
    }

    const resolved = await resolveJdtlsInstallation(options)
    expect(resolved?.home).toBe(bundled)
    expect(resolved?.serviceVersion).toBe('1.58.0.202604151538')
    expect((await resolveJdtlsInstallation({ ...options, resourcesPath: resources }))?.home).toBe(
      bundled
    )

    rmSync(bundled, { recursive: true, force: true })
    expect(await resolveJdtlsInstallation(options)).toBeNull()
  })
})
