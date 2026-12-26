import { useAppStoreKey } from '@/store/use-app-store-keys'
import { LeftCommitSidebar } from './LeftCommitSidebar'
import { LeftProjectSidebar } from './LeftProjectSidebar'

export function LeftPreviewSidebar(): React.JSX.Element {
  const view = useAppStoreKey('leftSidebarView')
  return view === 'commit' ? <LeftCommitSidebar /> : <LeftProjectSidebar />
}

export function usePreviewSidebarView(enabled: boolean): boolean {
  return useAppStoreKey(
    'leftSidebarView',
    (view) => enabled && (view === 'project' || view === 'commit')
  )
}
