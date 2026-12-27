import { ChevronDown, ChevronRight, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import type { JavaCallHierarchyDirection } from '../../../../../shared/java-navigation/java-navigation-contract'
import { expandJavaCallHierarchyNode } from '@/lib/editor/navigation/java-call-hierarchy-store'
import { openJavaCallHierarchyLocation } from '@/lib/editor/navigation/java-call-hierarchy-navigation'
import type { JavaCallHierarchyNode } from '@/lib/editor/navigation/java-call-hierarchy-types'

type Props = {
  node: JavaCallHierarchyNode
  nodesById: Record<string, JavaCallHierarchyNode>
  direction: JavaCallHierarchyDirection
  context: { worktreeId: string; runtimeEnvironmentId: string | null }
  depth: number
}

function baseName(relativePath: string): string {
  return relativePath.split('/').at(-1) ?? relativePath
}

export function JavaCallHierarchyTreeNode({
  node,
  nodesById,
  direction,
  context,
  depth
}: Props): React.JSX.Element {
  const t = useTranslate()
  const { item } = node
  const expandable = !node.cycle
  const emptyAfterExpand =
    node.expanded && node.loaded && !node.loading && !node.cycle && node.childIds.length === 0
  return (
    <div
      role="treeitem"
      aria-expanded={expandable ? node.expanded : undefined}
      data-testid="call-hierarchy-node"
      data-node-id={node.nodeId}
      data-item-name={item.name}
      data-cycle={String(node.cycle)}
      data-depth={depth}
      className="flex flex-col"
    >
      <div
        className="flex items-start gap-1 rounded-sm px-1 py-1 hover:bg-accent/50"
        style={{ paddingLeft: `${depth * 14 + 4}px` }}
      >
        {expandable ? (
          <Button
            type="button"
            variant="ghost-muted"
            size="icon-xs"
            data-testid="call-hierarchy-expand"
            aria-label={`${node.expanded ? t('components.javaCallHierarchy.collapse', '收起') : t('components.javaCallHierarchy.expand', '展开')} ${item.name}`}
            disabled={node.loading}
            className="mt-0.5 shrink-0"
            onClick={() => expandJavaCallHierarchyNode(node.nodeId)}
          >
            {node.loading ? (
              <Loader2 className="size-3 animate-spin" />
            ) : node.expanded ? (
              <ChevronDown className="size-3" />
            ) : (
              <ChevronRight className="size-3" />
            )}
          </Button>
        ) : (
          <span
            className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center text-[11px] text-muted-foreground"
            title={t('components.javaCallHierarchy.recursiveStopped', '递归调用，已停止展开')}
          >
            ↻
          </span>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <button
            type="button"
            data-testid="call-hierarchy-open-item"
            className="min-w-0 cursor-pointer truncate text-left text-xs font-medium text-foreground hover:underline"
            title={`${item.name}${item.detail ? ` · ${item.detail}` : ''}`}
            onClick={() =>
              openJavaCallHierarchyLocation(context, {
                filePath: item.filePath,
                relativePath: item.relativePath,
                range: item.selectionRange
              })
            }
          >
            {item.name}
          </button>
          <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-muted-foreground">
            {item.detail ? <span className="truncate">{item.detail}</span> : null}
            <span className="shrink-0">
              {`${baseName(item.relativePath)}:${item.selectionRange.start.line + 1}:${item.selectionRange.start.character + 1}`}
            </span>
            {node.cycle ? (
              <span className="text-[11px] text-muted-foreground">
                {t('components.javaCallHierarchy.recursiveStopped', '递归调用，已停止展开')}
              </span>
            ) : null}
          </div>
          {node.callSites.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1">
              {node.callSites.slice(0, 5).map((site) => (
                <button
                  key={`${site.filePath}:${site.range.start.line}:${site.range.start.character}:${site.range.end.line}:${site.range.end.character}`}
                  type="button"
                  data-testid="call-hierarchy-callsite"
                  data-line={site.range.start.line + 1}
                  data-column={site.range.start.character + 1}
                  className={cn(
                    'cursor-pointer rounded px-1 py-0.5 text-[11px] text-primary underline-offset-2 hover:underline'
                  )}
                  title={t('components.javaCallHierarchy.jumpToCallSite', '跳转到调用点 {{path}}', {
                    path: site.relativePath
                  })}
                  onClick={() => openJavaCallHierarchyLocation(context, site)}
                >
                  {`${t('components.javaCallHierarchy.callSite', '调用点')} ${baseName(site.relativePath)}:${site.range.start.line + 1}:${site.range.start.character + 1}`}
                </button>
              ))}
              {node.callSites.length > 5 ? (
                <span className="text-[11px] text-muted-foreground">
                  {`+${node.callSites.length - 5}`}
                </span>
              ) : null}
            </div>
          ) : null}
          {node.error ? (
            <div data-testid="call-hierarchy-node-error" className="text-[11px] text-destructive">
              {node.error}
            </div>
          ) : null}
          {emptyAfterExpand ? (
            <div
              data-testid="call-hierarchy-node-empty"
              className="text-[11px] text-muted-foreground"
            >
              {direction === 'incoming'
                ? t('components.javaCallHierarchy.noCallers', '没有调用者')
                : t('components.javaCallHierarchy.noCallees', '没有被调用者')}
            </div>
          ) : null}
        </div>
      </div>
      {node.expanded && node.childIds.length > 0 ? (
        <div role="group">
          {node.childIds.map((childId) =>
            nodesById[childId] ? (
              <JavaCallHierarchyTreeNode
                key={childId}
                node={nodesById[childId]}
                nodesById={nodesById}
                direction={direction}
                context={context}
                depth={depth + 1}
              />
            ) : null
          )}
        </div>
      ) : null}
    </div>
  )
}
