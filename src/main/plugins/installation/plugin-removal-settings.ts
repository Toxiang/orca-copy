import { pluginThemeSettingsAfterRemoval } from '../../../shared/plugins/appearance/plugin-theme-settings'
import { pluginFontSettingsAfterRemoval } from '../../../shared/plugins/appearance/plugin-font-settings'
import {
  isRetiredBundledThemePluginKey,
  normalizeRetiredThemePlugins
} from '../../../shared/plugins/catalog/bundled-plugin-identity'
import { normalizePluginIdList } from '../../../shared/plugins/approval/plugin-consent-state'
import type { Store } from '../../persistence/loading-store/store'
import { readPluginLockfile } from './plugin-install-lockfile-store'

/**
 * Forgets a removed plugin's consent, disabled flag, allowed external hosts, theme and font choices.
 * `keepDisabled`: Orca republishes a copy it ships on the next launch; that copy comes back off.
 */
export function clearRemovedPluginSettings(
  store: Pick<Store, 'getSettings' | 'updateSettings'>,
  pluginKey: string,
  {
    keepDisabled = false,
    retiredBundledTheme = false
  }: { keepDisabled?: boolean; retiredBundledTheme?: boolean } = {}
): void {
  const settings = store.getSettings()
  const consents = { ...settings.pluginConsents }
  delete consents[pluginKey]
  const pluginExternalHostGrants = { ...settings.pluginExternalHostGrants }
  delete pluginExternalHostGrants[pluginKey]
  const disabledPlugins = [
    ...normalizePluginIdList(settings.disabledPlugins).filter((key) => key !== pluginKey),
    ...(keepDisabled ? [pluginKey] : [])
  ]
  const retiredThemePlugins =
    retiredBundledTheme && isRetiredBundledThemePluginKey(pluginKey)
      ? normalizeRetiredThemePlugins([...(settings.retiredBundledThemePlugins ?? []), pluginKey])
      : null
  store.updateSettings(
    {
      pluginConsents: consents,
      disabledPlugins,
      pluginExternalHostGrants,
      ...(retiredThemePlugins ? { retiredBundledThemePlugins: retiredThemePlugins } : {}),
      ...pluginThemeSettingsAfterRemoval(settings, pluginKey, { retiredBundledTheme }),
      ...pluginFontSettingsAfterRemoval(settings, pluginKey)
    },
    // Why no origin: the uninstalling window must also drop the plugin's theme and font choices.
    { notifyListeners: true }
  )
}

/** A successful non-bundled install of a retired theme id supersedes its bundled retirement fact. */
export function clearRetiredThemePluginFactOnInstall(
  store: Pick<Store, 'getSettings' | 'updateSettings'>,
  pluginKey: string
): void {
  if (!isRetiredBundledThemePluginKey(pluginKey)) {
    return
  }
  const facts = normalizeRetiredThemePlugins(store.getSettings().retiredBundledThemePlugins)
  if (!facts.includes(pluginKey)) {
    return
  }
  store.updateSettings(
    { retiredBundledThemePlugins: facts.filter((key) => key !== pluginKey) },
    { notifyListeners: true }
  )
}

/** Drops facts whose retired theme plugin was later installed from a non-bundled source. */
export async function reconcileRetiredThemePluginFacts(
  store: Pick<Store, 'getSettings' | 'updateSettings'>,
  pluginsDir: string
): Promise<void> {
  const facts = normalizeRetiredThemePlugins(store.getSettings().retiredBundledThemePlugins)
  if (facts.length === 0) {
    return
  }
  const lock = await readPluginLockfile(pluginsDir).catch(() => null)
  if (!lock) {
    return
  }
  const reinstalled = facts.filter((key) => {
    const entry = lock.plugins[key]
    return entry !== undefined && entry.source.kind !== 'bundled'
  })
  if (reinstalled.length === 0) {
    return
  }
  store.updateSettings(
    { retiredBundledThemePlugins: facts.filter((key) => !reinstalled.includes(key)) },
    { notifyListeners: true }
  )
}
