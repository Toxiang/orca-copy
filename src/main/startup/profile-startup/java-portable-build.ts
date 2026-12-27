import { existsSync } from 'node:fs'
import { join, win32 } from 'node:path'

export function isJavaPortableBuild(): boolean {
  return (
    process.platform === 'win32' &&
    Boolean(process.resourcesPath) &&
    existsSync(join(process.resourcesPath, 'java-navigation', 'provenance.json'))
  )
}

export function getJavaPortableDaemonRoot(userDataPath: string): string | null {
  if (!isJavaPortableBuild()) {
    return null
  }
  const override = process.env.ORCA_CUSTOM_DAEMON_ROOT?.trim()
  if (override && win32.isAbsolute(override)) {
    return override
  }
  const localAppData = process.env.LOCALAPPDATA
  return localAppData && win32.isAbsolute(localAppData)
    ? join(localAppData, 'Orca-Custom-Java', 'DaemonHost')
    : join(userDataPath, 'daemon-host')
}
