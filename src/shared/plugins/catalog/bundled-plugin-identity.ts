import { hasOfficialPluginPublisher } from './plugin-marketplace'

/** The one third-party content plugin Orca ships as a bundled theme. */
export const BUNDLED_IDEA_THEME_PLUGIN_KEY = 'toxiang.gradianto-deep-ocean'
export const BUNDLED_IDEA_THEME_ID = `plugin:${BUNDLED_IDEA_THEME_PLUGIN_KEY}/gradianto-deep-ocean`
export const BUNDLED_IDEA_THEME_TERMINAL_THEME_ID = BUNDLED_IDEA_THEME_ID

/** Official themes Orca used to ship bundled and replaces with IDEA-Theme. */
export const RETIRED_BUNDLED_THEME_PLUGIN_KEYS = [
  'stablyai.orca-github-vscode-theme',
  'stablyai.orca-vscode-default-themes'
] as const

/** Bundled trust stays on Orca's publisher plus the exact bundled IDEA-Theme identity. */
export function isAllowedBundledPluginKey(pluginKey: string): boolean {
  return hasOfficialPluginPublisher(pluginKey) || pluginKey === BUNDLED_IDEA_THEME_PLUGIN_KEY
}

export function isBundledThirdPartyPluginKey(pluginKey: string): boolean {
  return pluginKey === BUNDLED_IDEA_THEME_PLUGIN_KEY
}

export function isRetiredBundledThemePluginKey(pluginKey: string): boolean {
  return (RETIRED_BUNDLED_THEME_PLUGIN_KEYS as readonly string[]).includes(pluginKey)
}

export function normalizeRetiredThemePlugins(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return []
  }
  return [
    ...new Set(
      value.filter(
        (pluginKey): pluginKey is string =>
          typeof pluginKey === 'string' && isRetiredBundledThemePluginKey(pluginKey)
      )
    )
  ]
}

export function retiredBundledThemePluginKey(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null
  }
  return (
    RETIRED_BUNDLED_THEME_PLUGIN_KEYS.find((pluginKey) =>
      value.startsWith(`plugin:${pluginKey}/`)
    ) ?? null
  )
}

export function isRetiredBundledThemeId(value: unknown): value is string {
  return retiredBundledThemePluginKey(value) !== null
}

const RETIRED_BUNDLED_LIGHT_THEME_IDS = new Set([
  'plugin:stablyai.orca-github-vscode-theme/github-light-default',
  'plugin:stablyai.orca-github-vscode-theme/github-light-high-contrast',
  'plugin:stablyai.orca-vscode-default-themes/vs-code-light',
  'plugin:stablyai.orca-vscode-default-themes/vs-code-light-modern'
])

export function retiredBundledThemeBase(value: unknown): 'light' | 'dark' | null {
  if (!isRetiredBundledThemeId(value)) {
    return null
  }
  return RETIRED_BUNDLED_LIGHT_THEME_IDS.has(value) ? 'light' : 'dark'
}
