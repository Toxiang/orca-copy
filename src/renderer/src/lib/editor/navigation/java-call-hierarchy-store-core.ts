import { useSyncExternalStore } from 'react'
import type { JavaNavigationStatus } from '../../../../../shared/java-navigation/java-navigation-contract'
import { javaNavigationApi } from './java-semantic-query'
import type {
  JavaCallHierarchyNode,
  JavaCallHierarchyPrepareState,
  JavaCallHierarchyState
} from './java-call-hierarchy-types'

export const initialJavaCallHierarchyState = (): JavaCallHierarchyState => ({
  open: false,
  prepareState: 'closed',
  sessionKey: null,
  worktreeId: null,
  projectRoot: null,
  runtimeEnvironmentId: null,
  direction: 'incoming',
  rootItems: [],
  rootIds: [],
  nodesById: {},
  generation: 0
})

let snapshot: JavaCallHierarchyState = initialJavaCallHierarchyState()
const listeners = new Set<() => void>()
export const callHierarchyPending = new Map<string, { generation: number }>()
let generationSequence = 0
let nodeSequence = 0
let requestSequence = 0

export function emitJavaCallHierarchy(next: JavaCallHierarchyState): void {
  snapshot = next
  for (const listener of listeners) {
    listener()
  }
}

export function getJavaCallHierarchySnapshot(): JavaCallHierarchyState {
  return snapshot
}

export function nextJavaCallHierarchyRequestId(): string {
  requestSequence += 1
  return `java-call-hierarchy-${Date.now()}-${requestSequence}`
}

export function nextJavaCallHierarchyNodeId(prefix: string): string {
  nodeSequence += 1
  return `${prefix}-${nodeSequence}`
}

export function nextJavaCallHierarchyGeneration(): number {
  generationSequence += 1
  return generationSequence
}

export function currentJavaCallHierarchyGeneration(): number {
  return generationSequence
}

export function cancelAllJavaCallHierarchyPending(): void {
  if (callHierarchyPending.size === 0) {
    return
  }
  const api = javaNavigationApi()
  for (const requestId of callHierarchyPending.keys()) {
    void api?.cancel({ requestId }).catch(() => {})
  }
  callHierarchyPending.clear()
}

export function failJavaCallHierarchyPanel(
  state: JavaCallHierarchyPrepareState,
  message: string,
  reason?: string,
  status?: JavaNavigationStatus
): void {
  cancelAllJavaCallHierarchyPending()
  const generation = nextJavaCallHierarchyGeneration()
  emitJavaCallHierarchy({
    ...snapshot,
    open: true,
    prepareState: state,
    message,
    reason,
    status,
    rootItems: [],
    rootIds: [],
    nodesById: {},
    generation,
    externalTargetsSkipped: undefined
  })
}

export function updateJavaCallHierarchyNode(
  nodes: Record<string, JavaCallHierarchyNode>,
  nodeId: string,
  patch: Partial<JavaCallHierarchyNode>
): Record<string, JavaCallHierarchyNode> {
  const existing = nodes[nodeId]
  return existing ? { ...nodes, [nodeId]: { ...existing, ...patch } } : nodes
}

export function subscribeJavaCallHierarchy(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useJavaCallHierarchyState(): JavaCallHierarchyState {
  return useSyncExternalStore(
    subscribeJavaCallHierarchy,
    getJavaCallHierarchySnapshot,
    getJavaCallHierarchySnapshot
  )
}
