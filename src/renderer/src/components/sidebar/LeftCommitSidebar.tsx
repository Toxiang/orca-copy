import { lazyWithPreload as lazy } from '@/app-shell/startup/lazy-with-retry'
import { RightSidebarPanelLoadingState } from '@/components/right-sidebar/RightSidebarPanelLoadingState'
import { rightSidebarPanelLoaders } from '@/components/right-sidebar/right-sidebar-panel-loaders'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useTranslate } from '@/i18n/use-translate'
import { LeftSidebarModeSwitch } from './LeftSidebarModeSwitch'

const SourceControl = lazy(rightSidebarPanelLoaders.sourceControl)

export function LeftCommitSidebar(): React.JSX.Element {
  const t = useTranslate()
  const sidebarOpen = useAppStoreKey('sidebarOpen')
  return (
    <div data-left-commit-sidebar="" className="flex min-h-0 flex-1 flex-col bg-worktree-sidebar">
      <LeftSidebarModeSwitch />
      <div className="min-h-0 flex-1 overflow-hidden">
        <SourceControl.WithFallback
          presentation="left-commit"
          fallback={
            <RightSidebarPanelLoadingState
              tab="source-control"
              title={t('components.leftCommitSidebar.sourceControl', 'Source Control')}
            />
          }
          recoveryEnabled={sidebarOpen}
        />
      </div>
    </div>
  )
}
