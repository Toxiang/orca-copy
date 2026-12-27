import { useAppStoreFields } from '@/store/use-app-store-keys'

/** Where the active workspace's FileExplorer is hosted: left Project panel or right sidebar. */
export function selectFileExplorerPanelActive(state: {
  activeView?: string
  leftSidebarView?: 'workspaces' | 'project' | 'commit'
  sidebarOpen: boolean
  rightSidebarOpen: boolean
  rightSidebarTab: string
}): boolean {
  const leftProjectVisible =
    state.leftSidebarView === 'project' &&
    state.sidebarOpen &&
    state.activeView !== 'settings' &&
    state.activeView !== 'activity' &&
    state.activeView !== 'space'
  if (leftProjectVisible) {
    return true
  }
  return (
    state.leftSidebarView !== 'project' &&
    state.rightSidebarOpen &&
    state.rightSidebarTab === 'explorer'
  )
}

export function useFileExplorerPanelActive(): boolean {
  return useAppStoreFields(
    ['activeView', 'leftSidebarView', 'sidebarOpen', 'rightSidebarOpen', 'rightSidebarTab'],
    selectFileExplorerPanelActive
  )
}
