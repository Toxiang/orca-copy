import { JdtlsRequestCancelledError, type JdtlsProcess } from './jdtls-lsp-client'
import { buildInitializeParams } from './jdtls-settings'
import { findProjectJavaSymbol } from './jdtls-project-index'

const SERVICE_READY_TIMEOUT_MS = 30000
const PROJECT_INDEX_TIMEOUT_MS = 25000

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export class JdtlsReadyGate {
  private ready = false
  private waiter: { resolve: () => void; timer: NodeJS.Timeout } | null = null

  markReady(): void {
    this.ready = true
    this.releaseWaiter()
  }

  wait(timeoutMs: number): Promise<void> {
    if (this.ready) {
      return Promise.resolve()
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiter = null
        reject(new Error('Java language server startup timed out'))
      }, timeoutMs)
      this.waiter = { resolve, timer }
    })
  }

  reset(): void {
    this.ready = false
    this.releaseWaiter()
  }

  cancel(): void {
    this.releaseWaiter()
  }

  private releaseWaiter(): void {
    const waiter = this.waiter
    this.waiter = null
    if (waiter) {
      clearTimeout(waiter.timer)
      waiter.resolve()
    }
  }
}

async function waitForProjectIndexed(
  client: JdtlsProcess,
  projectRoot: string,
  isCanceled: () => boolean
): Promise<void> {
  const symbol = await findProjectJavaSymbol(projectRoot)
  if (!symbol) {
    await delay(1000)
    return
  }
  const deadline = Date.now() + PROJECT_INDEX_TIMEOUT_MS
  while (Date.now() < deadline) {
    if (isCanceled()) {
      return
    }
    try {
      const result = await client.request(
        'workspace/symbol',
        { query: symbol },
        { timeoutMs: 8000 }
      )
      if (Array.isArray(result) && result.length > 0) {
        return
      }
    } catch (error) {
      if (error instanceof JdtlsRequestCancelledError) {
        return
      }
    }
    await delay(450)
  }
  throw new Error('Java project import timed out')
}

export async function bootstrapJdtlsSession(params: {
  client: JdtlsProcess
  projectRoot: string
  settings: Record<string, unknown>
  readyGate: JdtlsReadyGate
  isCanceled: () => boolean
  setStatus: (state: 'importing' | 'ready', reason: string) => void
}): Promise<void> {
  const { client, projectRoot, settings, readyGate, isCanceled, setStatus } = params
  await client.request('initialize', buildInitializeParams(projectRoot, settings), {
    timeoutMs: 60000
  })
  if (isCanceled()) {
    return
  }
  client.notify('initialized', {})
  client.notify('workspace/didChangeConfiguration', { settings })
  setStatus('importing', 'starting-server')
  await readyGate.wait(SERVICE_READY_TIMEOUT_MS)
  if (isCanceled()) {
    return
  }
  setStatus('importing', 'importing-project')
  await waitForProjectIndexed(client, projectRoot, isCanceled)
  if (isCanceled()) {
    return
  }
  setStatus('ready', 'imported')
}
