import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'

export type JdtlsInstallation = {
  home: string
  launcherJar: string
  configDir: string
  serviceVersion: string
  pluginsDir: string
}

export type JdkInstallation = {
  home: string
  executable: string
  major: number
  version: string
}

type JdtlsEnvironmentOptions = {
  appPath: string
  userData: string
  isPackaged: boolean
  resourcesPath?: string
}

type JdkResolutionOptions = {
  envVariables?: readonly string[]
  allowNewer: boolean
}

function isFile(filePath: string): boolean {
  try {
    return fs.statSync(filePath).isFile()
  } catch {
    return false
  }
}

function isDirectory(dirPath: string): boolean {
  try {
    return fs.statSync(dirPath).isDirectory()
  } catch {
    return false
  }
}

function configDirectoryName(): string {
  if (process.platform === 'win32') {
    return 'config_win'
  }
  if (process.platform === 'darwin') {
    return process.arch === 'arm64' ? 'config_mac_arm' : 'config_mac'
  }
  return process.arch === 'arm64' ? 'config_linux_arm' : 'config_linux'
}

function inspectJdtlsHome(home: string): JdtlsInstallation | null {
  const resolved = path.resolve(home)
  const pluginsDir = path.join(resolved, 'plugins')
  const configDir = path.join(resolved, configDirectoryName())
  if (!isDirectory(pluginsDir) || !isDirectory(configDir)) {
    return null
  }
  let entries: string[]
  try {
    entries = fs.readdirSync(pluginsDir)
  } catch {
    return null
  }
  const launcher = entries.find((name) => /^org\.eclipse\.equinox\.launcher_.*\.jar$/.test(name))
  const core = entries.find((name) => /^org\.eclipse\.jdt\.ls\.core_.*\.jar$/.test(name))
  if (!launcher || !core) {
    return null
  }
  const launcherJar = path.join(pluginsDir, launcher)
  if (!isFile(launcherJar)) {
    return null
  }
  return {
    home: resolved,
    launcherJar,
    configDir,
    pluginsDir,
    serviceVersion: core.replace(/^org\.eclipse\.jdt\.ls\.core_/, '').replace(/\.jar$/, '')
  }
}

export function javaNavigationResourcesRoot(options: JdtlsEnvironmentOptions): string {
  if (options.resourcesPath?.trim()) {
    return path.resolve(options.resourcesPath)
  }
  return options.isPackaged
    ? path.resolve(options.appPath, '..')
    : path.join(path.resolve(options.appPath), 'resources')
}

export function resolveBundledJdtlsInstallation(
  options: JdtlsEnvironmentOptions
): JdtlsInstallation | null {
  return inspectJdtlsHome(
    path.join(javaNavigationResourcesRoot(options), 'java-navigation', 'jdtls')
  )
}

export function resolveBundledJava21Runtime(
  options: JdtlsEnvironmentOptions
): JdkInstallation | null {
  const jdk = probeJava(
    path.join(javaNavigationResourcesRoot(options), 'java-navigation', 'java21')
  )
  return jdk?.major === 21 ? jdk : null
}

export function resolveJdtlsInstallation(
  options: JdtlsEnvironmentOptions
): JdtlsInstallation | null {
  if (options.isPackaged) {
    return resolveBundledJdtlsInstallation(options)
  }
  const candidates = [
    process.env.ORCA_JDTLS_HOME,
    path.resolve(options.appPath, '..', '.agent-specs', 'java-navigation-probe', 'jdtls-1.58.0'),
    path.resolve(process.cwd(), '..', '.agent-specs', 'java-navigation-probe', 'jdtls-1.58.0'),
    path.join(options.userData, 'java', 'jdtls'),
    path.join(options.appPath, 'resources', 'jdtls')
  ]
  for (const candidate of candidates) {
    if (!candidate) {
      continue
    }
    const installation = inspectJdtlsHome(candidate)
    if (installation) {
      return installation
    }
  }
  return null
}

function readReleaseVersion(javaHome: string): string | null {
  try {
    const release = fs.readFileSync(path.join(javaHome, 'release'), 'utf8')
    const match = /^JAVA_VERSION="([^"]+)"/m.exec(release)
    return match?.[1] ?? null
  } catch {
    return null
  }
}

export function javaMajorVersion(version: string | null): number | null {
  if (!version) {
    return null
  }
  const match = /^(\d+)(?:\.(\d+))?/.exec(version.trim())
  if (!match) {
    return null
  }
  const first = Number(match[1])
  if (first === 1 && match[2]) {
    return Number(match[2])
  }
  return Number.isFinite(first) ? first : null
}

function javaExecutableName(): string {
  return process.platform === 'win32' ? 'java.exe' : 'java'
}

function probeJava(javaHome: string): JdkInstallation | null {
  const home = path.resolve(javaHome)
  const executable = path.join(home, 'bin', javaExecutableName())
  if (!isFile(executable)) {
    return null
  }
  const releaseVersion = readReleaseVersion(home)
  const result = spawnSync(executable, ['-version'], {
    encoding: 'utf8',
    timeout: 5000,
    windowsHide: true
  })
  if (result.error) {
    return null
  }
  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
  const versionMatch = /version "([^"]+)"/.exec(output)
  const version = versionMatch?.[1] ?? releaseVersion
  const major = javaMajorVersion(version)
  if (!version || major === null) {
    return null
  }
  if (releaseVersion && javaMajorVersion(releaseVersion) !== major) {
    return null
  }
  return { home, executable, major, version }
}

function siblingJdkCandidates(requiredMajor: number): string[] {
  const javaHome = process.env.JAVA_HOME
  if (!javaHome) {
    return []
  }
  const parent = path.dirname(path.resolve(javaHome))
  let entries: string[]
  try {
    entries = fs.readdirSync(parent)
  } catch {
    return []
  }
  const pattern = new RegExp(
    `(?:^|[-_])j?dk?[-_]?${requiredMajor}(?:$|[-_.])|^java${requiredMajor}(?:$|[-_.])`,
    'i'
  )
  return entries
    .filter((name) => pattern.test(name) || new RegExp(`^java${requiredMajor}$`, 'i').test(name))
    .map((name) => path.join(parent, name))
}

export function resolveJdkInstallation(
  requiredMajor: number,
  options: JdkResolutionOptions
): JdkInstallation | null {
  const candidates = new Set<string>()
  for (const envName of options.envVariables ?? []) {
    const value = process.env[envName]?.trim()
    if (value) {
      candidates.add(value)
    }
  }
  if (process.env.JAVA_HOME?.trim()) {
    candidates.add(process.env.JAVA_HOME.trim())
  }
  for (const candidate of siblingJdkCandidates(requiredMajor)) {
    candidates.add(candidate)
  }
  const seen = new Set<string>()
  for (const candidate of candidates) {
    const resolved = path.resolve(candidate)
    const key = process.platform === 'win32' ? resolved.toLowerCase() : resolved
    if (seen.has(key)) {
      continue
    }
    seen.add(key)
    const jdk = probeJava(resolved)
    if (!jdk) {
      continue
    }
    if (options.allowNewer ? jdk.major < requiredMajor : jdk.major !== requiredMajor) {
      continue
    }
    return jdk
  }
  return null
}

export function isPathInsideRoot(root: string, target: string): boolean {
  const resolvedRoot = path.resolve(root)
  const resolvedTarget = path.resolve(target)
  const relative = path.relative(resolvedRoot, resolvedTarget)
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    return false
  }
  return true
}
