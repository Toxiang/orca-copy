import type {
  JavaCallHierarchyDirection,
  JavaCallHierarchyItem,
  JavaNavigationLocation,
  JavaNavigationStatus
} from '../../../../../shared/java-navigation/java-navigation-contract'

export type JavaCallHierarchyNode = {
  nodeId: string
  parentId: string | null
  item: JavaCallHierarchyItem
  callSites: JavaNavigationLocation[]
  childIds: string[]
  expanded: boolean
  loading: boolean
  loaded: boolean
  cycle: boolean
  error?: string
}

export type JavaCallHierarchyPrepareState =
  | 'closed'
  | 'loading'
  | 'ready'
  | 'empty'
  | 'disabled'
  | 'unavailable'
  | 'error'

export type JavaCallHierarchyState = {
  open: boolean
  prepareState: JavaCallHierarchyPrepareState
  message?: string
  reason?: string
  sessionKey: string | null
  worktreeId: string | null
  projectRoot: string | null
  runtimeEnvironmentId: string | null
  direction: JavaCallHierarchyDirection
  rootItems: JavaCallHierarchyItem[]
  rootIds: string[]
  nodesById: Record<string, JavaCallHierarchyNode>
  generation: number
  externalTargetsSkipped?: number
  status?: JavaNavigationStatus
}
