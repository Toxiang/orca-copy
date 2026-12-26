import { useTranslate } from '@/i18n/use-translate'
import { useGitCommitActionsSupport } from '@/runtime/source-control/git/git-commit-actions-capability'
import { shouldRenderCommitArea } from '../commit/component-gates'
import { SourceControlCommitSurface } from './commit-surface'
import type { SourceControlPanelReadyProps } from './panel-props'

function LeftCommitScopeSummary({
  model
}: {
  model: SourceControlPanelReadyProps['model']
}): React.JSX.Element {
  const t = useTranslate()
  const staged = model.grouped.staged.length
  const unstaged = model.grouped.unstaged.length + model.grouped.untracked.length
  const conflicts = model.unresolvedConflicts.length
  return (
    <div data-left-commit-scope="" className="px-3 pt-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-2xs font-semibold tracking-wider text-muted-foreground uppercase">
          {t('editorPreview.commit.scopeTitle', '待提交范围')}
        </span>
        <span
          data-left-commit-count=""
          className="shrink-0 text-2xs tabular-nums text-muted-foreground"
        >
          {t('editorPreview.commit.stagedCount', '{{count}} 个已暂存', { count: staged })}
        </span>
      </div>
      <p className="mt-1 text-2xs leading-relaxed text-muted-foreground">
        {staged > 0
          ? t(
              'editorPreview.commit.scopeHint',
              '只提交已暂存更改；未暂存和未跟踪内容会保留在工作区。'
            )
          : t('editorPreview.commit.emptyScopeHint', '暂存更改后才能提交。')}
      </p>
      {unstaged > 0 ? (
        <p className="mt-0.5 text-2xs text-muted-foreground">
          {t('editorPreview.commit.notIncluded', '{{count}} 个未暂存/未跟踪更改不会提交', {
            count: unstaged
          })}
        </p>
      ) : null}
      {model.hasPartiallyStagedChanges ? (
        <p data-left-commit-partial="" className="mt-0.5 text-2xs text-status-warning-text">
          {t('editorPreview.commit.partial', '部分暂存：同一文件还有未暂存内容')}
        </p>
      ) : null}
      {conflicts > 0 ? (
        <p className="mt-0.5 text-2xs text-status-warning-text">
          {t('editorPreview.commit.conflicts', '{{count}} 个冲突未解决，提交已禁用', {
            count: conflicts
          })}
        </p>
      ) : null}
    </div>
  )
}

/** Left commit view: the staged scope stays visible above the existing commit composer/action. */
export function LeftCommitActionFooter(
  props: SourceControlPanelReadyProps
): React.JSX.Element | null {
  const { model } = props
  const recovery = useGitCommitActionsSupport(
    model.conflictOperation === 'revert' ? model.activeRepoTarget : null
  )
  const shown =
    model.changeScope.kind !== 'commit' &&
    shouldRenderCommitArea(
      model.unresolvedConflicts.length,
      model.conflictOperation,
      recovery.supported
    )
  if (!shown) {
    return null
  }
  const showGenericEmptyState =
    model.changeScope.kind === 'all' &&
    model.statusReadError === undefined &&
    !model.hasUncommittedEntries &&
    model.branchSummary?.status === 'ready' &&
    model.branchEntries.length === 0
  return (
    <div data-left-commit-action="" className="shrink-0 border-t border-sidebar-border bg-sidebar">
      <LeftCommitScopeSummary model={model} />
      <SourceControlCommitSurface {...props} showGenericEmptyState={showGenericEmptyState} />
    </div>
  )
}
