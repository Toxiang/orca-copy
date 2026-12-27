import { pathToFileURL } from 'node:url'
import type { JdkInstallation } from './jdtls-environment'

export function buildJdtlsSettings(
  jdk: JdkInstallation,
  projectJdk: JdkInstallation | null
): Record<string, unknown> {
  const runtimes: { name: string; path: string; default?: boolean }[] = []
  if (projectJdk) {
    runtimes.push({ name: 'JavaSE-17', path: projectJdk.home, default: true })
  }
  runtimes.push({ name: 'JavaSE-21', path: jdk.home })
  return {
    java: {
      import: {
        maven: { enabled: true, offline: { enabled: true } },
        gradle: { enabled: true, offline: { enabled: true } }
      },
      configuration: {
        updateBuildConfiguration: 'automatic',
        runtimes
      },
      autobuild: { enabled: true },
      search: { scope: 'all' }
    }
  }
}

export function buildInitializeParams(
  projectRoot: string,
  settings: Record<string, unknown>
): Record<string, unknown> {
  const rootUri = pathToFileURL(projectRoot).toString()
  return {
    processId: process.pid,
    clientInfo: { name: 'orca-java-navigation', version: '1.0.0' },
    rootPath: projectRoot,
    rootUri,
    workspaceFolders: [{ uri: rootUri, name: projectRoot.split(/[\\/]/).at(-1) ?? projectRoot }],
    capabilities: {
      workspace: {
        configuration: true,
        workspaceFolders: true,
        didChangeConfiguration: { dynamicRegistration: true }
      },
      textDocument: {
        synchronization: { dynamicRegistration: true, didSave: true },
        definition: { linkSupport: true },
        implementation: { linkSupport: true },
        references: {}
      }
    },
    initializationOptions: { settings }
  }
}
