import { useEffect } from 'react'
import { ArrowDownToLine, ArrowUpFromLine, Braces, Loader2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useJavaNavigationUiState } from '@/lib/editor/navigation/java-navigation-status'
import {
  closeJavaCallHierarchy,
  setJavaCallHierarchyDirection,
  syncJavaCallHierarchyWithNavigationStatus,
  syncJavaCallHierarchyWithProject,
  useJavaCallHierarchyState
} from '@/lib/editor/navigation/java-call-hierarchy-store'
import { JavaCallHierarchyTreeNode } from './JavaCallHierarchyTreeNode'

export function JavaCallHierarchyPanel(): React.JSX.Element | null {
  const t = useTranslate()
  const state = useJavaCallHierarchyState()
  const navigationUi = useJavaNavigationUiState()
  const activeWorktreeId = useAppStoreKey('activeWorktreeId', (id) => id)

  useEffect(() => {
    syncJavaCallHierarchyWithNavigationStatus({
      key: navigationUi.key,
      status: navigationUi.status
    })
  }, [navigationUi.key, navigationUi.status])

  useEffect(() => {
    syncJavaCallHierarchyWithProject(activeWorktreeId)
  }, [activeWorktreeId])

  if (!state.open) {
    return null
  }
  const context =
    state.worktreeId && state.projectRoot
      ? { worktreeId: state.worktreeId, runtimeEnvironmentId: state.runtimeEnvironmentId }
      : null
  const ready = state.prepareState === 'ready'
  const root = state.rootItems[0]
  const directionLabel =
    state.direction === 'incoming'
      ? t('components.javaCallHierarchy.callers', '调用者')
      : t('components.javaCallHierarchy.callees', '被调用者')

  return (
    <section
      aria-label={t('components.javaCallHierarchy.panelAriaLabel', 'Java 调用层级')}
      data-testid="java-call-hierarchy-panel"
      data-call-hierarchy-state={state.prepareState}
      data-call-hierarchy-direction={state.direction}
      className="fixed top-11 right-3 z-40 flex max-h-[calc(100vh-112px)] w-[420px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-lg border border-border bg-background text-foreground shadow-lg"
    >
      <header className="flex items-center gap-2 border-b border-border px-3 py-2">
        <Braces className="size-4 shrink-0 text-muted-foreground" />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-medium">
            {t('components.javaCallHierarchy.title', '调用层级')}
          </span>
          {root ? (
            <span className="truncate text-[11px] text-muted-foreground">
              {`${root.name}${root.detail ? ` · ${root.detail}` : ''}`}
            </span>
          ) : null}
        </div>
        <Button
          type="button"
          variant="ghost-muted"
          size="xs-compact"
          data-testid="call-hierarchy-close"
          aria-label={t('components.javaCallHierarchy.close', '关闭调用层级')}
          onClick={closeJavaCallHierarchy}
        >
          <X className="size-3" />
        </Button>
      </header>

      <div className="flex items-center gap-1 border-b border-border px-2 py-1.5">
        <Button
          type="button"
          size="xs-compact"
          variant={state.direction === 'incoming' ? 'secondary' : 'ghost-muted'}
          data-testid="call-hierarchy-direction-incoming"
          aria-pressed={state.direction === 'incoming'}
          disabled={!ready}
          onClick={() => setJavaCallHierarchyDirection('incoming')}
        >
          <ArrowUpFromLine className="size-3" />
          {t('components.javaCallHierarchy.callers', '调用者')}
        </Button>
        <Button
          type="button"
          size="xs-compact"
          variant={state.direction === 'outgoing' ? 'secondary' : 'ghost-muted'}
          data-testid="call-hierarchy-direction-outgoing"
          aria-pressed={state.direction === 'outgoing'}
          disabled={!ready}
          onClick={() => setJavaCallHierarchyDirection('outgoing')}
        >
          <ArrowDownToLine className="size-3" />
          {t('components.javaCallHierarchy.callees', '被调用者')}
        </Button>
        <span className="ml-auto truncate text-[11px] text-muted-foreground">{directionLabel}</span>
      </div>

      <div
        className="min-h-0 flex-1 overflow-auto scrollbar-sleek px-1 py-1"
        data-testid="call-hierarchy-body"
      >
        {state.prepareState === 'loading' ? (
          <div
            data-testid="call-hierarchy-loading"
            className="flex items-center gap-2 px-2 py-3 text-xs text-muted-foreground"
          >
            <Loader2 className="size-3 animate-spin" />
            {t('components.javaCallHierarchy.loading', '正在准备调用层级…')}
          </div>
        ) : null}
        {state.prepareState === 'empty' ? (
          <div
            data-testid="call-hierarchy-empty"
            className="px-2 py-3 text-xs text-muted-foreground"
          >
            {state.message ??
              t('components.javaCallHierarchy.empty', '当前位置没有可用的调用层级。')}
          </div>
        ) : null}
        {state.prepareState === 'disabled' ||
        state.prepareState === 'unavailable' ||
        state.prepareState === 'error' ? (
          <div
            data-testid="call-hierarchy-unavailable"
            data-reason={state.reason ?? ''}
            className={cn(
              'flex flex-col gap-1 px-2 py-3 text-xs',
              state.prepareState === 'error' ? 'text-destructive' : 'text-muted-foreground'
            )}
          >
            <span>
              {state.message ?? t('components.javaCallHierarchy.unavailable', '调用层级不可用。')}
            </span>
            {state.reason ? (
              <span className="text-[11px]">
                {t('components.javaCallHierarchy.reason', '原因：{{reason}}', {
                  reason: state.reason
                })}
              </span>
            ) : null}
          </div>
        ) : null}
        {ready && context ? (
          <div
            role="tree"
            aria-label={t('components.javaCallHierarchy.treeLabel', '调用层级树')}
            data-testid="call-hierarchy-tree"
          >
            {state.rootIds.map((rootId) =>
              state.nodesById[rootId] ? (
                <JavaCallHierarchyTreeNode
                  key={rootId}
                  node={state.nodesById[rootId]}
                  nodesById={state.nodesById}
                  direction={state.direction}
                  context={context}
                  depth={0}
                />
              ) : null
            )}
          </div>
        ) : null}
      </div>

      <footer className="flex flex-col gap-0.5 border-t border-border px-3 py-1.5 text-[11px] text-muted-foreground">
        {(state.externalTargetsSkipped ?? 0) > 0 ? (
          <span>
            {t(
              'components.javaCallHierarchy.externalTargetsSkipped',
              '已跳过 {{count}} 个工作区外目标',
              { count: state.externalTargetsSkipped }
            )}
          </span>
        ) : null}
        <span>
          {t(
            'components.javaCallHierarchy.footerHint',
            '点击名称定位声明，点击调用点定位到调用行；Alt+← 返回。'
          )}
        </span>
      </footer>
    </section>
  )
}
