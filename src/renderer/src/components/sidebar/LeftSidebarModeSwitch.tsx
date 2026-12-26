import { FolderTree, GitBranch, LayoutList } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'

export function LeftSidebarModeSwitch({
  embedded = false
}: {
  embedded?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const view = useAppStoreKey('leftSidebarView')
  const itemClassName = (active: boolean): string =>
    cn(
      'flex h-6 min-w-0 flex-1 items-center justify-center gap-1 rounded px-2 text-[11px] font-medium transition-colors',
      active
        ? 'bg-worktree-sidebar-accent text-worktree-sidebar-accent-foreground'
        : 'text-worktree-sidebar-foreground/65 hover:bg-worktree-sidebar-foreground/8 hover:text-worktree-sidebar-foreground'
    )
  return (
    <div
      data-left-sidebar-mode-switch=""
      className={cn(
        'flex shrink-0 items-center gap-1',
        embedded ? 'pb-1' : 'border-b border-worktree-sidebar-border px-2 py-1.5'
      )}
    >
      <button
        type="button"
        data-left-sidebar-view="project"
        aria-pressed={view === 'project'}
        onClick={() => appStoreActions.setLeftSidebarView('project')}
        className={itemClassName(view === 'project')}
      >
        <FolderTree className="size-3 shrink-0" />
        <span className="truncate">{t('editorPreview.leftSidebar.project', '项目')}</span>
      </button>
      <button
        type="button"
        data-left-sidebar-view="workspaces"
        aria-pressed={view === 'workspaces'}
        onClick={() => appStoreActions.setLeftSidebarView('workspaces')}
        className={itemClassName(view === 'workspaces')}
      >
        <LayoutList className="size-3 shrink-0" />
        <span className="truncate">{t('editorPreview.leftSidebar.workspaces', '工作区')}</span>
      </button>
      <button
        type="button"
        data-left-sidebar-view="commit"
        aria-pressed={view === 'commit'}
        onClick={() => appStoreActions.setLeftSidebarView('commit')}
        className={itemClassName(view === 'commit')}
      >
        <GitBranch className="size-3 shrink-0" />
        <span className="truncate">{t('editorPreview.leftSidebar.commit', '提交')}</span>
      </button>
    </div>
  )
}
