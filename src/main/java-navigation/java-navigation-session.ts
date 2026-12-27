import { mkdir, stat } from 'node:fs/promises'
import path from 'node:path'
import type {
  JavaNavigationQueryRequest,
  JavaNavigationQueryResult,
  JavaNavigationStatus
} from '../../shared/java-navigation/java-navigation-contract'
import {
  resolveBundledJava21Runtime,
  resolveJdtlsInstallation,
  resolveJdkInstallation,
  type JdtlsInstallation,
  type JdkInstallation
} from './jdtls-environment'
import { JdtlsProcess } from './jdtls-lsp-client'
import { buildJdtlsSettings } from './jdtls-settings'
import { JavaNavigationStatusTracker } from './java-navigation-status-tracker'
import { runJavaNavigationQuery } from './java-navigation-query'
import { JdtlsReadyGate, bootstrapJdtlsSession } from './jdtls-session-bootstrap'

export type JavaNavigationSessionOptions = {
  worktreeId: string
  projectRoot: string
  hostId: string
  dataDir: string
  appPath: string
  userData: string
  isPackaged: boolean
  resourcesPath?: string
}

async function isDirectory(dirPath: string): Promise<boolean> {
  try {
    return (await stat(dirPath)).isDirectory()
  } catch {
    return false
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export class JavaNavigationSession {
  private readonly options: JavaNavigationSessionOptions
  private readonly tracker: JavaNavigationStatusTracker
  private readonly readyGate = new JdtlsReadyGate()
  private client: JdtlsProcess | null = null
  private bootstrapPromise: Promise<void> | null = null
  private ensurePromise: Promise<JavaNavigationStatus> | null = null
  private disposed = false
  private stopping = false
  private jdtls: JdtlsInstallation | null = null
  private jdk: JdkInstallation | null = null
  private settings: Record<string, unknown> = {}
  private documents = new Map<string, { version: number; text: string }>()
  private cancelledRequests = new Set<string>()
  private permanentFailure: string | null = null

  constructor(options: JavaNavigationSessionOptions) {
    this.options = options
    this.tracker = new JavaNavigationStatusTracker(options.projectRoot)
  }

  private buildStatus(
    state: JavaNavigationStatus['state'],
    extra: Partial<JavaNavigationStatus> = {}
  ): JavaNavigationStatus {
    return {
      state,
      projectRoot: this.options.projectRoot,
      ...(this.jdtls ? { serviceVersion: this.jdtls.serviceVersion } : {}),
      ...(this.jdk ? { javaHome: this.jdk.home, javaVersion: this.jdk.version } : {}),
      ...extra
    }
  }

  private setStatus(
    state: JavaNavigationStatus['state'],
    extra: Partial<JavaNavigationStatus> = {}
  ): JavaNavigationStatus {
    return this.tracker.set(this.buildStatus(state, extra))
  }

  statusSnapshot(): JavaNavigationStatus {
    return this.tracker.snapshot()
  }

  ensure(): Promise<JavaNavigationStatus> {
    if (this.disposed || this.stopping) {
      return Promise.resolve(this.statusSnapshot())
    }
    if (this.ensurePromise) {
      return this.ensurePromise
    }
    if (this.client || this.bootstrapPromise || this.permanentFailure) {
      return Promise.resolve(this.statusSnapshot())
    }
    const pending = this.startEnsure().finally(() => {
      if (this.ensurePromise === pending) {
        this.ensurePromise = null
      }
    })
    this.ensurePromise = pending
    return pending
  }

  private async startEnsure(): Promise<JavaNavigationStatus> {
    if (!(await isDirectory(this.options.projectRoot))) {
      this.permanentFailure = 'invalid-project-root'
      return this.setStatus('unavailable', { reason: 'invalid-project-root' })
    }
    if (this.options.hostId !== 'local') {
      this.permanentFailure = 'unsupported-host'
      return this.setStatus('unavailable', { reason: 'unsupported-host' })
    }
    const jdtls = await resolveJdtlsInstallation({
      appPath: this.options.appPath,
      userData: this.options.userData,
      isPackaged: this.options.isPackaged,
      ...(this.options.resourcesPath ? { resourcesPath: this.options.resourcesPath } : {})
    })
    if (this.disposed || this.stopping) {
      return this.statusSnapshot()
    }
    if (!jdtls) {
      this.permanentFailure = 'jdtls-not-found'
      return this.setStatus('unavailable', { reason: 'jdtls-not-found' })
    }
    const jdk = this.options.isPackaged
      ? await resolveBundledJava21Runtime({
          appPath: this.options.appPath,
          userData: this.options.userData,
          isPackaged: true,
          ...(this.options.resourcesPath ? { resourcesPath: this.options.resourcesPath } : {})
        })
      : await resolveJdkInstallation(21, {
          envVariables: ['ORCA_JDTLS_JAVA_HOME', 'ORCA_JAVA_HOME_21'],
          allowNewer: true
        })
    if (this.disposed || this.stopping) {
      return this.statusSnapshot()
    }
    if (!jdk) {
      this.permanentFailure = 'java-21-not-found'
      return this.setStatus('unavailable', { reason: 'java-21-not-found' })
    }
    const projectJdk = await resolveJdkInstallation(17, {
      envVariables: ['ORCA_JAVA17_HOME'],
      allowNewer: false
    })
    if (this.disposed || this.stopping) {
      return this.statusSnapshot()
    }
    this.jdtls = jdtls
    this.jdk = jdk
    this.settings = buildJdtlsSettings(jdk, projectJdk)
    try {
      await mkdir(this.options.dataDir, { recursive: true })
    } catch (error) {
      this.permanentFailure = 'data-dir-failed'
      return this.setStatus('unavailable', {
        reason: 'data-dir-failed',
        detail: error instanceof Error ? error.message : undefined
      })
    }
    if (this.disposed || this.stopping) {
      return this.statusSnapshot()
    }
    this.idleReset()
    this.setStatus('starting', { reason: 'spawning' })
    try {
      const client = new JdtlsProcess({
        javaExecutable: jdk.executable,
        javaHome: jdk.home,
        launcherJar: jdtls.launcherJar,
        configDir: jdtls.configDir,
        dataDir: this.options.dataDir,
        projectRoot: this.options.projectRoot,
        workspaceName: path.basename(this.options.projectRoot),
        settings: this.settings,
        onNotification: (method, params) => this.handleNotification(method, params),
        onExit: (detail) => this.handleClientExit(detail)
      })
      this.client = client
      client.start()
      this.bootstrapPromise = this.bootstrap(client).catch((error: unknown) => {
        if (this.disposed || this.stopping) {
          return
        }
        this.client?.kill()
        this.client = null
        this.bootstrapPromise = null
        this.setStatus('unavailable', {
          reason: 'initialize-failed',
          detail: error instanceof Error ? error.message : 'initialize failed'
        })
      })
    } catch (error) {
      this.client = null
      this.bootstrapPromise = null
      this.permanentFailure = 'spawn-failed'
      return this.setStatus('unavailable', {
        reason: 'spawn-failed',
        detail: error instanceof Error ? error.message : undefined
      })
    }
    return this.statusSnapshot()
  }

  private idleReset(): void {
    this.readyGate.reset()
    this.documents.clear()
    this.cancelledRequests.clear()
  }

  private async bootstrap(client: JdtlsProcess): Promise<void> {
    await bootstrapJdtlsSession({
      client,
      projectRoot: this.options.projectRoot,
      settings: this.settings,
      readyGate: this.readyGate,
      isCanceled: () => this.disposed || this.stopping || this.client !== client,
      setStatus: (state, reason) => this.setStatus(state, { reason })
    })
    if (this.disposed || this.stopping || this.client !== client) {
      return
    }
    this.bootstrapPromise = null
  }

  private handleNotification(method: string, params: unknown): void {
    if (method !== 'language/status' || !isRecord(params)) {
      return
    }
    const combined = `${typeof params.type === 'string' ? params.type : ''} ${typeof params.message === 'string' ? params.message : ''}`
    if (/ServiceReady/i.test(combined)) {
      this.readyGate.markReady()
    }
  }

  private handleClientExit(detail: string): void {
    if (this.disposed || this.stopping) {
      return
    }
    this.client = null
    this.bootstrapPromise = null
    this.idleReset()
    this.setStatus('unavailable', { reason: 'server-exited', detail })
  }

  waitForSettled(timeoutMs: number): Promise<JavaNavigationStatus> {
    return this.tracker.waitForSettled(timeoutMs)
  }

  isClosed(): boolean {
    return this.disposed || this.stopping
  }

  activeClient(): JdtlsProcess | null {
    return this.client
  }

  documentsMap(): Map<string, { version: number; text: string }> {
    return this.documents
  }

  consumeCancelled(requestId: string): boolean {
    return this.cancelledRequests.delete(requestId)
  }

  cancel(requestId: string): void {
    this.cancelledRequests.add(requestId)
    if (this.cancelledRequests.size > 128) {
      const first = this.cancelledRequests.values().next().value
      if (first) {
        this.cancelledRequests.delete(first)
      }
    }
    this.client?.cancel(requestId)
  }

  abortPending(): void {
    this.client?.rejectAllPending(new Error('Java navigation session stopped'))
  }

  query(request: JavaNavigationQueryRequest): Promise<JavaNavigationQueryResult> {
    return runJavaNavigationQuery(this, request)
  }

  async stop(): Promise<JavaNavigationStatus> {
    this.disposed = true
    this.stopping = true
    const client = this.client
    this.client = null
    this.bootstrapPromise = null
    this.readyGate.cancel()
    const stopped = this.setStatus('idle', { reason: 'stopped' })
    this.idleReset()
    if (client) {
      client.rejectAllPending(new Error('Java navigation session stopped'))
      await client.shutdown()
    }
    return { ...stopped }
  }

  dispose(): void {
    if (this.disposed) {
      return
    }
    this.disposed = true
    this.stopping = true
    this.readyGate.cancel()
    const client = this.client
    this.client = null
    this.bootstrapPromise = null
    client?.kill()
  }
}
