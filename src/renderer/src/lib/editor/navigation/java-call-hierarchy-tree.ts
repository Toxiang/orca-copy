import type { JavaCallHierarchyItem } from '../../../../../shared/java-navigation/java-navigation-contract'
import type { JavaCallHierarchyNode } from './java-call-hierarchy-types'

export function callHierarchyItemIdentity(item: JavaCallHierarchyItem): string {
  return [item.filePath, item.kind, item.name, item.detail ?? ''].join('|')
}

export function createCallHierarchyRootNode(
  nodeId: string,
  item: JavaCallHierarchyItem
): JavaCallHierarchyNode {
  return {
    nodeId,
    parentId: null,
    item,
    callSites: [],
    childIds: [],
    expanded: false,
    loading: false,
    loaded: false,
    cycle: false
  }
}

export function ancestorItemIdentities(
  nodesById: Record<string, JavaCallHierarchyNode>,
  nodeId: string
): Set<string> {
  const identities = new Set<string>()
  let current: JavaCallHierarchyNode | undefined = nodesById[nodeId]
  const visited = new Set<string>()
  while (current && !visited.has(current.nodeId)) {
    visited.add(current.nodeId)
    identities.add(callHierarchyItemIdentity(current.item))
    current = current.parentId ? nodesById[current.parentId] : undefined
  }
  return identities
}
