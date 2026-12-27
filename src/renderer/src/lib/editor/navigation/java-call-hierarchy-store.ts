import type { JavaNavigationStatus } from '../../../../../shared/java-navigation/java-navigation-contract'
import {
  javaCallHierarchyNavigationStatusChanged,
  javaCallHierarchyStatusFailure
} from './java-call-hierarchy-status'
import {
  cancelAllJavaCallHierarchyPending,
  emitJavaCallHierarchy,
  failJavaCallHierarchyPanel,
  getJavaCallHierarchySnapshot,
  initialJavaCallHierarchyState,
  nextJavaCallHierarchyGeneration
} from './java-call-hierarchy-store-core'

export {
  getJavaCallHierarchySnapshot,
  subscribeJavaCallHierarchy,
  useJavaCallHierarchyState
} from './java-call-hierarchy-store-core'
export {
  expandJavaCallHierarchyNode,
  setJavaCallHierarchyDirection
} from './java-call-hierarchy-store-expand'
export { openJavaCallHierarchy } from './java-call-hierarchy-store-open'

export function closeJavaCallHierarchy(): void {
  cancelAllJavaCallHierarchyPending()
  nextJavaCallHierarchyGeneration()
  emitJavaCallHierarchy(initialJavaCallHierarchyState())
}

export function syncJavaCallHierarchyWithNavigationStatus(ui: {
  key: string | null
  status: JavaNavigationStatus | null
}): void {
  const snapshot = getJavaCallHierarchySnapshot()
  const action = javaCallHierarchyNavigationStatusChanged(ui, snapshot)
  if (action === 'close') {
    closeJavaCallHierarchy()
    return
  }
  if (action === 'invalidate' && ui.status) {
    const failure = javaCallHierarchyStatusFailure(ui.status)
    if (failure) {
      failJavaCallHierarchyPanel(failure.state, failure.message, failure.reason, ui.status)
    }
  }
}

export function syncJavaCallHierarchyWithProject(activeWorktreeId: string | null): void {
  const snapshot = getJavaCallHierarchySnapshot()
  if (snapshot.open && snapshot.worktreeId && activeWorktreeId !== snapshot.worktreeId) {
    closeJavaCallHierarchy()
  }
}
