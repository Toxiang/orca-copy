export const JAVA_NAVIGATION_CHANNELS = {
  ensure: 'javaNavigation:ensure',
  status: 'javaNavigation:status',
  query: 'javaNavigation:query',
  cancel: 'javaNavigation:cancel',
  stop: 'javaNavigation:stop',
  setAuthorization: 'javaNavigation:setAuthorization',
  prepareCallHierarchy: 'javaNavigation:prepareCallHierarchy',
  expandCallHierarchy: 'javaNavigation:expandCallHierarchy'
} as const

export type JavaNavigationState =
  | 'idle'
  | 'disabled'
  | 'starting'
  | 'importing'
  | 'ready'
  | 'unavailable'

export type JavaNavigationStatus = {
  state: JavaNavigationState
  authorized?: boolean
  reason?: string
  detail?: string
  serviceVersion?: string
  javaHome?: string
  javaVersion?: string
  projectRoot?: string
}

export type JavaNavigationSessionArgs = {
  worktreeId: string
  projectRoot: string
  executionHostId?: string | null
  runtimeEnvironmentId?: string | null
}

export type JavaNavigationQueryKind = 'definition' | 'implementation' | 'references'

export type JavaNavigationPosition = {
  line: number
  character: number
}

export type JavaNavigationRange = {
  start: JavaNavigationPosition
  end: JavaNavigationPosition
}

export type JavaNavigationLocation = {
  filePath: string
  relativePath: string
  range: JavaNavigationRange
}

export type JavaNavigationQueryRequest = JavaNavigationSessionArgs & {
  requestId: string
  filePath: string
  relativePath: string
  languageId: string
  documentText: string
  documentVersion: number
  position: JavaNavigationPosition
  kind: JavaNavigationQueryKind
  includeDeclaration?: boolean
}

export type JavaNavigationQueryResult = {
  status: JavaNavigationStatus
  locations: JavaNavigationLocation[]
  externalTargetsSkipped?: number
  cancelled?: boolean
  error?: string
}

export type JavaNavigationCancelRequest = {
  requestId: string
}

export type JavaNavigationAuthorizationRequest = JavaNavigationSessionArgs & {
  authorized: boolean
}

export type JavaCallHierarchyDirection = 'incoming' | 'outgoing'

export type JavaCallHierarchyItem = {
  id: string
  name: string
  detail?: string
  kind: number
  filePath: string
  relativePath: string
  range: JavaNavigationRange
  selectionRange: JavaNavigationRange
}

export type JavaCallHierarchyCall = {
  item: JavaCallHierarchyItem
  callSites: JavaNavigationLocation[]
}

export type JavaCallHierarchyPrepareRequest = Omit<
  JavaNavigationQueryRequest,
  'kind' | 'includeDeclaration'
>

export type JavaCallHierarchyExpandRequest = JavaNavigationSessionArgs & {
  requestId: string
  itemId: string
  direction: JavaCallHierarchyDirection
}

export type JavaCallHierarchyPrepareResult = {
  status: JavaNavigationStatus
  roots: JavaCallHierarchyItem[]
  externalTargetsSkipped?: number
  cancelled?: boolean
  error?: string
}

export type JavaCallHierarchyExpandResult = {
  status: JavaNavigationStatus
  calls: JavaCallHierarchyCall[]
  externalTargetsSkipped?: number
  cancelled?: boolean
  error?: string
}
