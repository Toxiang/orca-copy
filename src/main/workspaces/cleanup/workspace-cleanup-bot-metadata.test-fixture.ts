import { getDefaultPersistedState } from '../../../shared/orca-profiles/constants'
import { LOCAL_EXECUTION_HOST_ID } from '../../../shared/execution-host/execution-host'
import type { Repo } from '../../../shared/repository/repo-types'
import { composeWorktreeHostIdentity } from '../../../shared/worktree/host-qualified-identity'
import { canonicalWorktreeIdentity } from '../../../shared/worktree/identity'
import type { WorktreeMeta } from '../../../shared/worktree/meta-types'

export function metadataWithRemoteLegacyOwner(
  repo: Repo,
  worktreeId: string,
  lastActivityAt: number
) {
  const state = getDefaultPersistedState(repo.path)
  const remote: WorktreeMeta = {
    hostId: 'ssh:other-host',
    instanceId: 'remote-instance',
    displayName: 'Remote worktree',
    comment: '',
    linkedIssue: null,
    linkedPR: null,
    linkedLinearIssue: null,
    isArchived: false,
    isUnread: false,
    isPinned: false,
    sortOrder: 0,
    lastActivityAt
  }
  const local: WorktreeMeta = {
    ...remote,
    hostId: LOCAL_EXECUTION_HOST_ID,
    instanceId: 'local-instance',
    displayName: 'Local automation worktree',
    automationProvenance: {
      kind: 'created-by-automation',
      automationId: 'local-automation',
      automationRunId: 'local-run',
      automationNameSnapshot: 'Local automation',
      automationRunTitleSnapshot: 'Local per-run worktree',
      executionTargetType: 'local',
      executionTargetId: LOCAL_EXECUTION_HOST_ID,
      projectId: repo.id,
      repoId: repo.id,
      createdAt: lastActivityAt
    }
  }
  const localKey = canonicalWorktreeIdentity({
    worktreeId,
    executionHostId: LOCAL_EXECUTION_HOST_ID,
    instanceId: local.instanceId!
  })
  state.worktreeMeta[worktreeId] = remote
  state.worktreeMetaByIdentity = { [localKey]: local }
  state.worktreeIdentityAliases = {
    [composeWorktreeHostIdentity(LOCAL_EXECUTION_HOST_ID, worktreeId)]: [localKey]
  }
  return state
}
