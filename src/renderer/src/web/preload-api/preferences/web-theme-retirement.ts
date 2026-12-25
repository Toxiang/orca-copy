import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import { migrateRetiredBundledThemeSettings } from '../../../../../shared/plugins/appearance/plugin-theme-settings'
import { normalizeRetiredThemePlugins } from '../../../../../shared/plugins/catalog/bundled-plugin-identity'

const RETIRED_THEME_FACTS_STORAGE_KEY = 'orca.web.retiredBundledThemePlugins.v1'

function factsStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

function isFactsMap(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readFactsMap(): Record<string, unknown> {
  const raw = factsStorage()?.getItem(RETIRED_THEME_FACTS_STORAGE_KEY)
  if (!raw) {
    return {}
  }
  try {
    const parsed: unknown = JSON.parse(raw)
    return isFactsMap(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

/** Host retirement facts for one paired runtime environment; another host never inherits them. */
export function readRetiredThemeFactsForEnvironment(environmentId: string | null): string[] {
  if (!environmentId) {
    return []
  }
  return normalizeRetiredThemePlugins(readFactsMap()[environmentId])
}

/** Records the current host's facts under its environment id, clearing stale entries when empty. */
export function rememberRetiredThemeFactsForEnvironment(
  environmentId: string | null,
  facts: unknown
): string[] {
  const normalized = normalizeRetiredThemePlugins(facts)
  if (!environmentId) {
    return normalized
  }
  const map = readFactsMap()
  const current = normalizeRetiredThemePlugins(map[environmentId])
  if (
    current.length === normalized.length &&
    current.every((key, index) => key === normalized[index])
  ) {
    return normalized
  }
  const next = { ...map }
  if (normalized.length === 0) {
    Reflect.deleteProperty(next, environmentId)
  } else {
    next[environmentId] = normalized
  }
  try {
    factsStorage()?.setItem(RETIRED_THEME_FACTS_STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Storage may be full; the host fact still migrates the current session in memory.
  }
  return normalized
}

export function migrateRetiredWebThemeSettings(
  settings: Partial<GlobalSettings>,
  retiredPluginKeys: unknown
): Partial<GlobalSettings> {
  return migrateRetiredBundledThemeSettings(
    settings,
    normalizeRetiredThemePlugins(retiredPluginKeys)
  )
}

export function withHostRetiredBundledThemes(
  base: GlobalSettings,
  retiredPluginKeys: unknown
): GlobalSettings {
  return {
    ...base,
    ...migrateRetiredWebThemeSettings(base, retiredPluginKeys)
  }
}

export function pluginThemeChoicesChanged(
  stored: Partial<GlobalSettings>,
  migrated: Partial<GlobalSettings>
): boolean {
  return (
    (
      [
        'pluginAppThemeLight',
        'pluginAppThemeDark',
        'editorThemeLight',
        'editorThemeDark',
        'terminalThemeDark',
        'terminalThemeLight'
      ] as const
    ).some((key) => stored[key] !== migrated[key]) ||
    JSON.stringify(stored.terminalPluginPalettes ?? []) !==
      JSON.stringify(migrated.terminalPluginPalettes ?? []) ||
    JSON.stringify(stored.retiredBundledThemePlugins ?? []) !==
      JSON.stringify(migrated.retiredBundledThemePlugins ?? [])
  )
}
