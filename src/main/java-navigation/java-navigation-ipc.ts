import { app, ipcMain } from 'electron'
import {
  JAVA_NAVIGATION_CHANNELS,
  type JavaCallHierarchyExpandResult,
  type JavaCallHierarchyPrepareResult,
  type JavaNavigationQueryResult,
  type JavaNavigationStatus
} from '../../shared/java-navigation/java-navigation-contract'
import { isFullTrustRendererSender } from '../ipc/renderer-requests/main-renderer-sender-trust'
import type { Store } from '../persistence/loading-store/store'
import type { RuntimeWorktreeLifecycleEvent } from '../runtime/workspaces/lifecycle/worktree-lifecycle-event'
import { JavaNavigationManager } from './java-navigation-manager'
import { onJavaNavigationWorkspaceRemoved } from './java-navigation-workspace-lifecycle'

function assertTrustedSender(sender: Parameters<typeof isFullTrustRendererSender>[0]): void {
  if (!isFullTrustRendererSender(sender)) {
    throw new Error('Unauthorized Java navigation request')
  }
}

type WorktreeLifecycleSource = {
  onWorktreeLifecycle?: (listener: (event: RuntimeWorktreeLifecycleEvent) => void) => () => void
}

export function registerJavaNavigationHandlers(
  store: Store,
  runtime?: WorktreeLifecycleSource
): JavaNavigationManager {
  const manager = new JavaNavigationManager({
    appPath: app.getAppPath(),
    userData: app.getPath('userData'),
    isPackaged: app.isPackaged,
    resourcesPath: process.resourcesPath,
    workspaces: store
  })
  const removeWorkspaceListener = onJavaNavigationWorkspaceRemoved((event) =>
    manager.handleWorkspaceRemoved(event)
  )
  const removeLifecycleListener = runtime?.onWorktreeLifecycle?.((event) => {
    if (event.kind !== 'removed') {
      return
    }
    void manager
      .handleWorkspaceRemoved({
        hostId: event.hostId,
        worktreeIds: [event.worktreeId],
        paths: [event.path]
      })
      .catch((error: unknown) => {
        console.warn('[java-navigation] worktree removal cleanup failed', error)
      })
  })
  ipcMain.handle(
    JAVA_NAVIGATION_CHANNELS.ensure,
    async (event, args: unknown): Promise<JavaNavigationStatus> => {
      assertTrustedSender(event.sender)
      return manager.ensure(args)
    }
  )
  ipcMain.handle(
    JAVA_NAVIGATION_CHANNELS.status,
    async (event, args: unknown): Promise<JavaNavigationStatus> => {
      assertTrustedSender(event.sender)
      return manager.status(args)
    }
  )
  ipcMain.handle(
    JAVA_NAVIGATION_CHANNELS.query,
    async (event, args: unknown): Promise<JavaNavigationQueryResult> => {
      assertTrustedSender(event.sender)
      return manager.query(args)
    }
  )
  ipcMain.handle(JAVA_NAVIGATION_CHANNELS.cancel, (event, args: unknown): void => {
    assertTrustedSender(event.sender)
    manager.cancel(args)
  })
  ipcMain.handle(
    JAVA_NAVIGATION_CHANNELS.stop,
    async (event, args: unknown): Promise<JavaNavigationStatus> => {
      assertTrustedSender(event.sender)
      return manager.stop(args)
    }
  )
  ipcMain.handle(
    JAVA_NAVIGATION_CHANNELS.setAuthorization,
    async (event, args: unknown): Promise<JavaNavigationStatus> => {
      assertTrustedSender(event.sender)
      return manager.setAuthorization(args)
    }
  )
  ipcMain.handle(
    JAVA_NAVIGATION_CHANNELS.prepareCallHierarchy,
    async (event, args: unknown): Promise<JavaCallHierarchyPrepareResult> => {
      assertTrustedSender(event.sender)
      return manager.prepareCallHierarchy(args)
    }
  )
  ipcMain.handle(
    JAVA_NAVIGATION_CHANNELS.expandCallHierarchy,
    async (event, args: unknown): Promise<JavaCallHierarchyExpandResult> => {
      assertTrustedSender(event.sender)
      return manager.expandCallHierarchy(args)
    }
  )
  app.once('will-quit', () => {
    removeWorkspaceListener()
    removeLifecycleListener?.()
    manager.disposeAll()
  })
  return manager
}
