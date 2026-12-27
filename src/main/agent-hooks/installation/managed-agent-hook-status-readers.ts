import type { AgentHookInstallStatus } from '../../../shared/agent-hook-listener/configuration/agent-hook-types'
import { MANAGED_AGENT_HOOK_STATUS_READERS } from './managed-agent-hook-registry'
import { errorStatus } from './managed-agent-hook-status-report'

export async function getManagedAgentHookStatuses(
  agents?: readonly string[]
): Promise<AgentHookInstallStatus[]> {
  const readers = agents
    ? MANAGED_AGENT_HOOK_STATUS_READERS.filter(([agent]) => agents.includes(agent))
    : MANAGED_AGENT_HOOK_STATUS_READERS
  return await Promise.all(
    readers.map(async ([agent, getStatus]) => {
      try {
        return await getStatus()
      } catch (error) {
        return errorStatus(agent, error)
      }
    })
  )
}
