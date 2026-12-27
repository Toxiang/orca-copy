import type { ChildProcessWithoutNullStreams } from 'node:child_process'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { spawnProcess } from '@orca/process-host'
import { extractLspMessages, type JsonRpcMessage } from './jdtls-lsp-framing'
import { terminateProcessTree } from './jdtls-process-tree'

export type JdtlsProcessOptions = {
  javaExecutable: string
  javaHome: string
  launcherJar: string
  configDir: string
  dataDir: string
  projectRoot: string
  workspaceName: string
  settings: Record<string, unknown>
  onNotification?: (method: string, params: unknown) => void
  onExit?: (detail: string) => void
}

export class JdtlsRequestCancelledError extends Error {
  constructor(message = 'Java navigation request cancelled') {
    super(message)
    this.name = 'JdtlsRequestCancelledError'
  }
}

type PendingRequest = {
  resolve: (value: unknown) => void
  reject: (error: Error) => void
  timer: NodeJS.Timeout
  requestId?: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export class JdtlsProcess {
  private readonly options: JdtlsProcessOptions
  private child: ChildProcessWithoutNullStreams | null = null
  private nextId = 1
  private pending = new Map<number, PendingRequest>()
  private requestIds = new Map<string, number>()
  private stdoutBuffer: Buffer<ArrayBufferLike> = Buffer.alloc(0)
  private exiting = false
  private exited = false
  private exitPromise: Promise<void>
  private resolveExit: () => void = () => {}

  constructor(options: JdtlsProcessOptions) {
    this.options = options
    this.exitPromise = new Promise((resolve) => {
      this.resolveExit = resolve
    })
  }

  start(): void {
    if (this.child) {
      return
    }
    const env = {
      ...process.env,
      JAVA_HOME: this.options.javaHome,
      PATH: `${path.dirname(this.options.javaExecutable)}${path.delimiter}${process.env.PATH ?? ''}`
    }
    const args = [
      '-Declipse.application=org.eclipse.jdt.ls.core.id1',
      '-Dosgi.bundles.defaultStartLevel=4',
      '-Declipse.product=org.eclipse.jdt.ls.core.product',
      '-Dlog.level=WARNING',
      '-Xmx1G',
      '--add-modules=ALL-SYSTEM',
      '--add-opens',
      'java.base/java.util=ALL-UNNAMED',
      '--add-opens',
      'java.base/java.lang=ALL-UNNAMED',
      '-jar',
      this.options.launcherJar,
      '-configuration',
      this.options.configDir,
      '-data',
      this.options.dataDir
    ]
    const child = spawnProcess({
      program: this.options.javaExecutable,
      args,
      cwd: this.options.dataDir,
      env,
      stdio: 'pipe',
      detached: process.platform !== 'win32',
      timeoutMs: null
    })
    this.child = child
    child.stdout.on('data', (chunk: Buffer) => this.handleStdout(chunk))
    child.stderr.resume()
    child.on('error', (error) => {
      this.handleExit(`spawn-error: ${error.message}`)
    })
    child.on('exit', (code, signal) => {
      this.handleExit(`exit:${code ?? 'null'}:${signal ?? 'null'}`)
    })
  }

  isRunning(): boolean {
    return this.child !== null && !this.exited
  }

  private handleStdout(chunk: Buffer): void {
    this.stdoutBuffer = Buffer.concat([this.stdoutBuffer, chunk])
    const { messages, rest } = extractLspMessages(this.stdoutBuffer)
    this.stdoutBuffer = rest
    for (const message of messages) {
      this.handleMessage(message)
    }
  }

  private handleMessage(message: JsonRpcMessage): void {
    if (message.id !== undefined && message.method) {
      this.handleServerRequest(message.id, message.method, message.params)
      return
    }
    if (message.id !== undefined) {
      const id = typeof message.id === 'number' ? message.id : Number(message.id)
      const pending = this.pending.get(id)
      if (!pending) {
        return
      }
      this.pending.delete(id)
      if (pending.requestId) {
        this.requestIds.delete(pending.requestId)
      }
      clearTimeout(pending.timer)
      if (message.error) {
        const code = message.error.code
        const text = typeof message.error.message === 'string' ? message.error.message : 'LSP error'
        pending.reject(code === -32800 ? new JdtlsRequestCancelledError(text) : new Error(text))
      } else {
        pending.resolve(message.result)
      }
      return
    }
    if (message.method === 'language/status' || message.method === '$/progress') {
      this.options.onNotification?.(message.method, message.params)
    }
  }

  private handleServerRequest(id: number | string, method: string, params: unknown): void {
    let result: unknown = null
    if (method === 'workspace/configuration') {
      const items = isRecord(params) && Array.isArray(params.items) ? params.items : []
      result = items.map((item) => {
        const section =
          isRecord(item) && typeof item.section === 'string' ? item.section : undefined
        return this.sectionValue(section)
      })
    } else if (method === 'workspace/workspaceFolders') {
      result = [
        {
          uri: pathToFileURL(this.options.projectRoot).toString(),
          name: this.options.workspaceName
        }
      ]
    } else if (method === 'workspace/applyEdit') {
      result = { applied: false }
    }
    this.write({ jsonrpc: '2.0', id, result })
  }

  private sectionValue(section?: string): unknown {
    if (!section) {
      return this.options.settings
    }
    let value: unknown = this.options.settings
    for (const segment of section.split('.')) {
      if (!isRecord(value) || !(segment in value)) {
        return undefined
      }
      value = value[segment]
    }
    return value
  }

  private write(message: unknown): boolean {
    if (!this.child || this.exited) {
      return false
    }
    try {
      const json = JSON.stringify(message)
      this.child.stdin.write(`Content-Length: ${Buffer.byteLength(json, 'utf8')}\r\n\r\n${json}`)
      return true
    } catch {
      return false
    }
  }

  request(
    method: string,
    params: unknown,
    options?: { timeoutMs?: number; requestId?: string }
  ): Promise<unknown> {
    if (!this.child || this.exited) {
      return Promise.reject(new Error('Java language server is not running'))
    }
    const id = this.nextId++
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        if (options?.requestId) {
          this.requestIds.delete(options.requestId)
        }
        reject(new Error(`LSP request timed out: ${method}`))
      }, options?.timeoutMs ?? 30000)
      this.pending.set(id, {
        resolve,
        reject,
        timer,
        requestId: options?.requestId
      })
      if (options?.requestId) {
        this.requestIds.set(options.requestId, id)
      }
      if (!this.write({ jsonrpc: '2.0', id, method, params })) {
        this.pending.delete(id)
        clearTimeout(timer)
        if (options?.requestId) {
          this.requestIds.delete(options.requestId)
        }
        reject(new Error(`Failed to write LSP request: ${method}`))
      }
    })
  }

  notify(method: string, params: unknown): void {
    this.write({ jsonrpc: '2.0', method, params })
  }

  cancel(requestId: string): boolean {
    const id = this.requestIds.get(requestId)
    if (id === undefined) {
      return false
    }
    this.requestIds.delete(requestId)
    const pending = this.pending.get(id)
    if (!pending) {
      return false
    }
    this.pending.delete(id)
    clearTimeout(pending.timer)
    this.write({ jsonrpc: '2.0', method: '$/cancelRequest', params: { id } })
    pending.reject(new JdtlsRequestCancelledError())
    return true
  }

  rejectAllPending(error: Error): void {
    const pending = [...this.pending.values()]
    this.pending.clear()
    this.requestIds.clear()
    for (const request of pending) {
      clearTimeout(request.timer)
      request.reject(error)
    }
  }

  private handleExit(detail: string): void {
    if (this.exited) {
      return
    }
    this.exited = true
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer)
      pending.reject(new Error(`Java language server stopped (${detail})`))
    }
    this.pending.clear()
    this.requestIds.clear()
    this.child?.stdin.destroy()
    this.resolveExit()
    if (!this.exiting) {
      this.options.onExit?.(detail)
    }
  }

  async shutdown(): Promise<void> {
    if (!this.child || this.exited) {
      return
    }
    if (this.exiting) {
      await this.exitPromise
      return
    }
    this.exiting = true
    try {
      await this.request('shutdown', null, { timeoutMs: 2000 })
    } catch {
      // The server can exit before acknowledging shutdown; terminate below.
    }
    this.notify('exit', null)
    if (this.child && !this.exited) {
      const termination = terminateProcessTree(this.child)
      await Promise.all([termination, Promise.race([this.exitPromise, delay(2000)])])
    }
    this.child = null
  }

  kill(): void {
    if (this.exited) {
      return
    }
    this.exiting = true
    this.write({ jsonrpc: '2.0', id: this.nextId++, method: 'shutdown', params: null })
    this.notify('exit', null)
    void terminateProcessTree(this.child)
  }
}
