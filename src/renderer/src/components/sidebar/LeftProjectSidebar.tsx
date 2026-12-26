import { lazyWithPreload as lazy } from '@/app-shell/startup/lazy-with-retry'
import { appStoreActions } from '@/store/actions'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { FileExplorer } from '@/components/right-sidebar/right-sidebar-panel-loaders'
import { useTranslate } from '@/i18n/use-translate'
import { LeftSidebarModeSwitch } from './LeftSidebarModeSwitch'

const LinkedFolderList = lazy(
  () => import('@/components/right-sidebar/file-explorer/panel/LinkedFolderList')
)

export function LeftProjectSidebar(): React.JSX.Element {
  const t = useTranslate()
  const sidebarOpen = useAppStoreKey('sidebarOpen')
  const linkedFolder = useAppStoreFields(
    ['linkedExplorerFolder', 'activeWorktreeId', 'rightSidebarRouteRequestId'],
    ({ linkedExplorerFolder: folder, activeWorktreeId, rightSidebarRouteRequestId }) =>
      folder?.shownInWorktreeId === activeWorktreeId &&
      folder?.routeRequestId === rightSidebarRouteRequestId
        ? folder
        : null
  )
  const fallback = (
    <div className="flex h-full items-center justify-center px-3 text-center text-[11px] text-muted-foreground">
      {t('editorPreview.leftSidebar.loadingFiles', '加载文件树…')}
    </div>
  )
  return (
    <div
      data-left-project-sidebar=""
      data-orca-explorer-host="left-project"
      className="flex min-h-0 flex-1 flex-col bg-worktree-sidebar"
    >
      <LeftSidebarModeSwitch />
      {linkedFolder ? (
        <LinkedFolderList.WithFallback
          folder={linkedFolder}
          onExit={() => appStoreActions.showLeftProjectFiles()}
          fallback={fallback}
          recoveryEnabled={sidebarOpen}
        />
      ) : (
        <FileExplorer.WithFallback fallback={fallback} recoveryEnabled={sidebarOpen} />
      )}
    </div>
  )
}
