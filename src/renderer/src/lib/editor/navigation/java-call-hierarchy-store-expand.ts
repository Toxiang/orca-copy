import type { JavaCallHierarchyDirection } from '../../../../../shared/java-navigation/java-navigation-contract'
import { translate } from '@/i18n/i18n'
import { javaNavigationApi } from './java-semantic-query'
import { javaCallHierarchyStatusFailure } from './java-call-hierarchy-status'
import {
  ancestorItemIdentities,
  callHierarchyItemIdentity,
  createCallHierarchyRootNode
} from './java-call-hierarchy-tree'
import {
  callHierarchyPending,
  cancelAllJavaCallHierarchyPending,
  emitJavaCallHierarchy,
  failJavaCallHierarchyPanel,
  getJavaCallHierarchySnapshot,
  nextJavaCallHierarchyGeneration,
  nextJavaCallHierarchyNodeId,
  nextJavaCallHierarchyRequestId,
  updateJavaCallHierarchyNode
} from './java-call-hierarchy-store-core'
import type { JavaCallHierarchyNode } from './java-call-hierarchy-types'

export async function requestJavaCallHierarchyExpand(
  nodeId: string,
  generation: number
): Promise<void> {
  const current = getJavaCallHierarchySnapshot()
  const node = current.nodesById[nodeId]
  if (!node || node.loading || node.cycle) {
    return
  }
  if (node.loaded) {
    emitJavaCallHierarchy({
      ...current,
      nodesById: updateJavaCallHierarchyNode(current.nodesById, nodeId, {
        expanded: !node.expanded
      })
    })
    return
  }
  if (!current.worktreeId || !current.projectRoot) {
    return
  }
  const api = javaNavigationApi()
  if (!api) {
    emitJavaCallHierarchy({
      ...current,
      nodesById: updateJavaCallHierarchyNode(current.nodesById, nodeId, {
        loading: false,
        loaded: true,
        expanded: true,
        error: translate(
          'components.javaCallHierarchy.errors.desktopApiUnavailable',
          '桌面 Java 导航 API 不可用。'
        )
      })
    })
    return
  }
  const requestId = nextJavaCallHierarchyRequestId()
  callHierarchyPending.set(requestId, { generation })
  emitJavaCallHierarchy({
    ...current,
    nodesById: updateJavaCallHierarchyNode(current.nodesById, nodeId, {
      loading: true,
      error: undefined
    })
  })
  try {
    const result = await api.expandCallHierarchy({
      worktreeId: current.worktreeId,
      projectRoot: current.projectRoot,
      executionHostId: 'local',
      runtimeEnvironmentId: current.runtimeEnvironmentId,
      requestId,
      itemId: node.item.id,
      direction: current.direction
    })
    if (callHierarchyPending.get(requestId)?.generation !== generation) {
      return
    }
    callHierarchyPending.delete(requestId)
    const latestSnapshot = getJavaCallHierarchySnapshot()
    if (latestSnapshot.generation !== generation || !latestSnapshot.open) {
      return
    }
    const latest = latestSnapshot.nodesById[nodeId]
    if (!latest) {
      return
    }
    const failure = javaCallHierarchyStatusFailure(result.status, result.error)
    if (failure) {
      failJavaCallHierarchyPanel(failure.state, failure.message, failure.reason, result.status)
      return
    }
    if (result.cancelled) {
      failJavaCallHierarchyPanel(
        'unavailable',
        translate(
          'components.javaCallHierarchy.errors.cancelled',
          '调用层级请求已取消，请重新运行。'
        ),
        'cancelled',
        result.status
      )
      return
    }
    const ancestors = ancestorItemIdentities(latestSnapshot.nodesById, nodeId)
    const siblingIdentities = new Set<string>()
    const childIds: string[] = []
    const nextNodes: Record<string, JavaCallHierarchyNode> = { ...latestSnapshot.nodesById }
    for (const call of result.calls) {
      const identity = callHierarchyItemIdentity(call.item)
      const cycle = ancestors.has(identity)
      if (!cycle && siblingIdentities.has(identity)) {
        continue
      }
      siblingIdentities.add(identity)
      const childId = nextJavaCallHierarchyNodeId('call-node')
      childIds.push(childId)
      nextNodes[childId] = {
        nodeId: childId,
        parentId: nodeId,
        item: call.item,
        callSites: call.callSites,
        childIds: [],
        expanded: false,
        loading: false,
        loaded: cycle,
        cycle
      }
    }
    nextNodes[nodeId] = {
      ...latest,
      loading: false,
      loaded: true,
      expanded: true,
      childIds,
      error: undefined
    }
    emitJavaCallHierarchy({
      ...latestSnapshot,
      nodesById: nextNodes,
      status: result.status,
      externalTargetsSkipped: result.externalTargetsSkipped ?? latestSnapshot.externalTargetsSkipped
    })
  } catch (error) {
    callHierarchyPending.delete(requestId)
    const latestSnapshot = getJavaCallHierarchySnapshot()
    if (latestSnapshot.generation !== generation || !latestSnapshot.open) {
      return
    }
    emitJavaCallHierarchy({
      ...latestSnapshot,
      nodesById: updateJavaCallHierarchyNode(latestSnapshot.nodesById, nodeId, {
        loading: false,
        loaded: true,
        expanded: true,
        error:
          error instanceof Error
            ? error.message
            : translate('components.javaCallHierarchy.errors.expandFailed', '调用层级展开失败。')
      })
    })
  }
}

export function expandJavaCallHierarchyNode(nodeId: string): void {
  void requestJavaCallHierarchyExpand(nodeId, getJavaCallHierarchySnapshot().generation)
}

export function setJavaCallHierarchyDirection(direction: JavaCallHierarchyDirection): void {
  const current = getJavaCallHierarchySnapshot()
  if (!current.open || current.prepareState !== 'ready' || current.direction === direction) {
    return
  }
  cancelAllJavaCallHierarchyPending()
  const generation = nextJavaCallHierarchyGeneration()
  const nodesById: Record<string, JavaCallHierarchyNode> = {}
  const rootIds: string[] = []
  for (const item of current.rootItems) {
    const nodeId = nextJavaCallHierarchyNodeId('call-root')
    rootIds.push(nodeId)
    nodesById[nodeId] = createCallHierarchyRootNode(nodeId, item)
  }
  emitJavaCallHierarchy({
    ...current,
    direction,
    generation,
    rootIds,
    nodesById,
    message: undefined,
    reason: undefined,
    externalTargetsSkipped: undefined
  })
  for (const rootId of rootIds) {
    void requestJavaCallHierarchyExpand(rootId, generation)
  }
}
