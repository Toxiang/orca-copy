import { readdir, readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { runProcess } from '@orca/process-host'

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

async function isFile(filePath: string): Promise<boolean> {
  try {
    return (await stat(filePath)).isFile()
  } catch {
    return false
  }
}

async function isDirectory(dirPath: string): Promise<boolean> {
  try {
    return (await stat(dirPath)).isDirectory()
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

async function inspectJdtlsHome(home: string): Promise<JdtlsInstallation | null> {
  const resolved = path.resolve(home)
  const pluginsDir = path.join(resolved, 'plugins')
  const configDir = path.join(resolved, configDirectoryName())
  if (!(await isDirectory(pluginsDir)) || !(await isDirectory(configDir))) {
    return null
  }
  let entries: string[]
  try {
    entries = await readdir(pluginsDir)
  } catch {
    return null
  }
  const launcher = entries.find((name) => /^org\.eclipse\.equinox\.launcher_.*\.jar$/.test(name))
  const core = entries.find((name) => /^org\.eclipse\.jdt\.ls\.core_.*\.jar$/.test(name))
  if (!launcher || !core) {
    return null
  }
  const launcherJar = path.join(pluginsDir, launcher)
  if (!(await isFile(launcherJar))) {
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

export async function resolveBundledJdtlsInstallation(
  options: JdtlsEnvironmentOptions
): Promise<JdtlsInstallation | null> {
  return inspectJdtlsHome(
    path.join(javaNavigationResourcesRoot(options), 'java-navigation', 'jdtls')
  )
}

export async function resolveBundledJava21Runtime(
  options: JdtlsEnvironmentOptions
): Promise<JdkInstallation | null> {
  const jdk = await probeJava(
    path.join(javaNavigationResourcesRoot(options), 'java-navigation', 'java21')
  )
  return jdk?.major === 21 ? jdk : null
}

export async function resolveJdtlsInstallation(
  options: JdtlsEnvironmentOptions
): Promise<JdtlsInstallation | null> {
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
    const installation = await inspectJdtlsHome(candidate)
    if (installation) {
      return installation
    }
  }
  return null
}

async function readReleaseVersion(javaHome: string): Promise<string | null> {
  try {
    const release = await readFile(path.join(javaHome, 'release'), 'utf8')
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

async function probeJava(javaHome: string): Promise<JdkInstallation | null> {
  const home = path.resolve(javaHome)
  const executable = path.join(home, 'bin', javaExecutableName())
  if (!(await isFile(executable))) {
    return null
  }
  const releaseVersion = await readReleaseVersion(home)
  let stdout: string
  let stderr: string
  try {
    const result = await runProcess(
      {
        program: executable,
        args: ['-version'],
        timeoutMs: 5000,
        maxOutputBytes: 64 * 1024
      },
      'tail'
    )
    if (result.timedOut) {
      return null
    }
    stdout = result.stdout
    stderr = result.stderr
  } catch {
    return null
  }
  const output = `${stdout}\n${stderr}`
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

async function siblingJdkCandidates(requiredMajor: number): Promise<string[]> {
  const javaHome = process.env.JAVA_HOME
  if (!javaHome) {
    return []
  }
  const parent = path.dirname(path.resolve(javaHome))
  let entries: string[]
  try {
    entries = await readdir(parent)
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

export async function resolveJdkInstallation(
  requiredMajor: number,
  options: JdkResolutionOptions
): Promise<JdkInstallation | null> {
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
  for (const candidate of await siblingJdkCandidates(requiredMajor)) {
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
    const jdk = await probeJava(resolved)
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
