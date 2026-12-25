import { join } from 'node:path'
import { isQualifiedPluginKey } from '../../../shared/plugins/manifest/plugin-manifest'
import { getUserPluginsDir } from '../discovery/plugin-discovery'

export async function marketplaceRollbackVersion(
  userDataPath: string,
  pluginKey: string
): Promise<string | null> {
  if (!isQualifiedPluginKey(pluginKey)) {
    return null
  }
  const { readPluginRollbackVersion } = await import('../installation/plugin-rollback-candidate')
  return readPluginRollbackVersion(join(getUserPluginsDir(userDataPath), pluginKey))
}
