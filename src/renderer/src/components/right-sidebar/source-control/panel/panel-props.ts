import type { SourceControlPanelModel } from './use-panel-model'

export type SourceControlPanelPresentation = 'sidebar' | 'left-commit'

export type SourceControlPanelReadyProps = {
  activeRepo: NonNullable<SourceControlPanelModel['activeRepo']>
  activeWorktree: NonNullable<SourceControlPanelModel['activeWorktree']>
  currentWorktreeId: string
  model: SourceControlPanelModel
  presentation?: SourceControlPanelPresentation
  worktreePath: string
}
