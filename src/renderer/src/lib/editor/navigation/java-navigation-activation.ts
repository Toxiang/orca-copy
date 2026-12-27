import type * as Monaco from 'monaco-editor'
import type {
  JavaNavigationSessionArgs,
  JavaNavigationStatus
} from '../../../../../shared/java-navigation/java-navigation-contract'
import { resolveModelNavContext } from './monaco-navigation-context'
import {
  isJavaSemanticContext,
  javaNavigationApi,
  javaNavigationSessionArgs,
  javaNavigationSessionKey
} from './java-semantic-query'
import {
  clearActiveJavaNavigationStatus,
  getJavaNavigationStatusSnapshot,
  setActiveJavaNavigationStatus
} from './java-navigation-status'

export function activateJavaNavigationForModel(model: Monaco.editor.ITextModel): () => void {
  const ctx = resolveModelNavContext(model)
  if (!isJavaSemanticContext(ctx)) {
    return () => {}
  }
  const api = javaNavigationApi()
  const key = javaNavigationSessionKey(ctx)
  if (!api) {
    setActiveJavaNavigationStatus(
      {
        state: 'unavailable',
        reason: 'desktop-api-unavailable',
        projectRoot: ctx.worktreePath
      },
      key,
      ctx.worktreeId
    )
    return () => clearActiveJavaNavigationStatus(key)
  }
  let disposed = false
  let timer: ReturnType<typeof setTimeout> | null = null
  const clearTimer = (): void => {
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
  }
  const refresh = async (ensure: boolean): Promise<void> => {
    try {
      const args = javaNavigationSessionArgs(ctx)
      const status = ensure ? await api.ensure(args) : await api.status(args)
      if (disposed) {
        return
      }
      setActiveJavaNavigationStatus(status, key, ctx.worktreeId)
      if (status.state === 'starting' || status.state === 'importing' || status.state === 'idle') {
        clearTimer()
        timer = setTimeout(() => void refresh(false), 600)
      }
    } catch {
      if (!disposed) {
        setActiveJavaNavigationStatus(
          {
            state: 'unavailable',
            reason: 'ipc-error',
            projectRoot: ctx.worktreePath
          },
          key,
          ctx.worktreeId
        )
      }
    }
  }
  void refresh(true)
  return () => {
    disposed = true
    clearTimer()
    clearActiveJavaNavigationStatus(key)
  }
}

async function pollAuthorizedJavaNavigation(
  api: NonNullable<ReturnType<typeof javaNavigationApi>>,
  args: JavaNavigationSessionArgs,
  key: string,
  worktreeId: string
): Promise<void> {
  for (let attempt = 0; attempt < 90; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 500))
    const current = getJavaNavigationStatusSnapshot()
    if (current.key !== key || current.worktreeId !== worktreeId) {
      return
    }
    let status: JavaNavigationStatus
    try {
      status = await api.status(args)
    } catch {
      return
    }
    const latest = getJavaNavigationStatusSnapshot()
    if (latest.key !== key || latest.worktreeId !== worktreeId) {
      return
    }
    setActiveJavaNavigationStatus(status, key, worktreeId)
    if (status.state !== 'starting' && status.state !== 'importing' && status.state !== 'idle') {
      return
    }
  }
}

export async function setJavaNavigationAuthorizationForUi(options: {
  key: string
  worktreeId: string
  projectRoot: string
  enabled: boolean
}): Promise<JavaNavigationStatus> {
  const api = javaNavigationApi()
  if (!api) {
    throw new Error('desktop-api-unavailable')
  }
  const args: JavaNavigationSessionArgs = {
    worktreeId: options.worktreeId,
    projectRoot: options.projectRoot,
    executionHostId: 'local',
    runtimeEnvironmentId: null
  }
  const authorization = await api.setAuthorization({ ...args, authorized: options.enabled })
  setActiveJavaNavigationStatus(authorization, options.key, options.worktreeId, true)
  if (!options.enabled) {
    return authorization
  }
  const status = await api.ensure(args)
  setActiveJavaNavigationStatus(status, options.key, options.worktreeId, true)
  void pollAuthorizedJavaNavigation(api, args, options.key, options.worktreeId)
  return status
}
