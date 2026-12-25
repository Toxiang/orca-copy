import type { GlobalSettings } from '../../settings/global-settings-types'
import type {
  AppThemeSlotSelection,
  CodeEditorThemeChoice
} from './plugin-appearance-settings-types'
import { MATCH_TERMINAL_APP_THEME } from './plugin-appearance-settings-types'
export { MATCH_TERMINAL_APP_THEME } from './plugin-appearance-settings-types'
export {
  hasLegacyMatchTerminalSidebar,
  legacyMatchTerminalSidebarWrite,
  syncLegacyMatchTerminalSidebar
} from './plugin-theme-legacy-sidebar'
import type { TerminalPluginPalette } from '../../terminal-themes/terminal-color-overrides'
import { DEFAULT_TERMINAL_THEME_LIGHT } from '../../terminal-themes/terminal-theme-defaults'
import {
  hasUsableTerminalThemeColors,
  normalizeTerminalColorOverrides
} from '../../terminal-themes/terminal-custom-themes'
import {
  BUNDLED_IDEA_THEME_ID,
  BUNDLED_IDEA_THEME_TERMINAL_THEME_ID,
  normalizeRetiredThemePlugins,
  isRetiredBundledThemePluginKey,
  retiredBundledThemePluginKey,
  retiredBundledThemeBase
} from '../catalog/bundled-plugin-identity'

type PluginThemeSettings = Pick<
  GlobalSettings,
  | 'pluginAppTheme'
  | 'pluginAppThemeLight'
  | 'pluginAppThemeDark'
  | 'editorThemeLight'
  | 'editorThemeDark'
  | 'pluginIconTheme'
  | 'themeBeforePlugin'
  | 'terminalPluginPalettes'
  | 'retiredBundledThemePlugins'
>

/** The setting that holds the app theme for one light/dark mode. */
export function pluginAppThemeSlotUpdate(
  base: 'light' | 'dark',
  id: AppThemeSlotSelection | null
): Pick<GlobalSettings, 'pluginAppThemeLight'> | Pick<GlobalSettings, 'pluginAppThemeDark'> {
  return base === 'dark' ? { pluginAppThemeDark: id } : { pluginAppThemeLight: id }
}

/** The setting that holds the code editor theme for one light/dark mode. */
export function editorThemeSlotUpdate(
  base: 'light' | 'dark',
  choice: CodeEditorThemeChoice | null
): Pick<GlobalSettings, 'editorThemeLight'> | Pick<GlobalSettings, 'editorThemeDark'> {
  return base === 'dark' ? { editorThemeDark: choice } : { editorThemeLight: choice }
}

// Two terminal slots (dark, light) can each hold one plugin palette.
const MAX_TERMINAL_PLUGIN_PALETTES = 2
const PLUGIN_CONTENT_ID =
  /^plugin:[a-z0-9][a-z0-9-]{0,63}\.[a-z0-9][a-z0-9-]{0,63}\/[a-z0-9][a-z0-9-]{0,63}$/

function contentId(value: unknown): `plugin:${string}` | null {
  return typeof value === 'string' && PLUGIN_CONTENT_ID.test(value)
    ? `plugin:${value.slice('plugin:'.length)}`
    : null
}

function editorThemeChoice(value: unknown): CodeEditorThemeChoice | null {
  return value === 'light' || value === 'dark' ? value : contentId(value)
}

export function normalizePluginTerminalPalettes(value: unknown): TerminalPluginPalette[] {
  if (!Array.isArray(value)) {
    return []
  }
  const result: TerminalPluginPalette[] = []
  for (const entry of value) {
    const id =
      typeof entry === 'object' && entry !== null && 'id' in entry ? contentId(entry.id) : null
    const colors = normalizeTerminalColorOverrides(
      typeof entry === 'object' && entry !== null && 'colors' in entry ? entry.colors : undefined
    )
    if (id && hasUsableTerminalThemeColors(colors) && !result.some((p) => p.id === id)) {
      result.push({ id, colors })
    }
  }
  return result.slice(0, MAX_TERMINAL_PLUGIN_PALETTES)
}

function appThemeSlot(value: unknown): AppThemeSlotSelection | null {
  return value === MATCH_TERMINAL_APP_THEME ? MATCH_TERMINAL_APP_THEME : contentId(value)
}

/** Unvalidated plugin theme keys as a settings write or load carries them. */
export type PluginThemeSettingsInput = { [Key in keyof PluginThemeSettings]?: unknown }

/** Bounds plugin theme settings on every write and load; only keys present in `input` return. */
export function normalizePluginThemeSettings(
  input: PluginThemeSettingsInput
): Partial<PluginThemeSettings> {
  const result: Partial<PluginThemeSettings> = {}
  if ('pluginAppTheme' in input) {
    result.pluginAppTheme = contentId(input.pluginAppTheme)
  }
  if ('pluginAppThemeLight' in input) {
    result.pluginAppThemeLight = appThemeSlot(input.pluginAppThemeLight)
  }
  if ('pluginAppThemeDark' in input) {
    result.pluginAppThemeDark = appThemeSlot(input.pluginAppThemeDark)
  }
  if ('editorThemeLight' in input) {
    result.editorThemeLight = editorThemeChoice(input.editorThemeLight)
  }
  if ('editorThemeDark' in input) {
    result.editorThemeDark = editorThemeChoice(input.editorThemeDark)
  }
  if ('pluginIconTheme' in input) {
    result.pluginIconTheme = contentId(input.pluginIconTheme)
  }
  if ('themeBeforePlugin' in input) {
    const theme = input.themeBeforePlugin
    result.themeBeforePlugin =
      theme === 'system' || theme === 'dark' || theme === 'light' ? theme : null
  }
  if ('terminalPluginPalettes' in input) {
    result.terminalPluginPalettes = normalizePluginTerminalPalettes(input.terminalPluginPalettes)
  }
  if ('retiredBundledThemePlugins' in input) {
    result.retiredBundledThemePlugins = normalizeRetiredThemePlugins(
      input.retiredBundledThemePlugins
    )
  }
  return result
}

type RetiredBundledThemeSettingsInput = Partial<
  Pick<
    GlobalSettings,
    | 'pluginAppTheme'
    | 'pluginAppThemeDark'
    | 'pluginAppThemeLight'
    | 'editorThemeDark'
    | 'editorThemeLight'
    | 'terminalThemeDark'
    | 'terminalThemeLight'
    | 'terminalPluginPalettes'
    | 'themeBeforePlugin'
  >
>

/** Replaces choices of the retired bundled GitHub/VS Code themes with their replacement. */
export function migrateRetiredBundledThemeSettings(
  settings: RetiredBundledThemeSettingsInput,
  retiredPluginKeys: unknown
): Partial<GlobalSettings> {
  const retiredKeys = new Set(normalizeRetiredThemePlugins(retiredPluginKeys))
  if (retiredKeys.size === 0) {
    return {}
  }
  const retiredBy = (value: unknown): boolean => {
    const key = retiredBundledThemePluginKey(value)
    return key !== null && retiredKeys.has(key)
  }
  const update: Partial<GlobalSettings> = {}
  if (retiredBy(settings.pluginAppTheme)) {
    const base = retiredBundledThemeBase(settings.pluginAppTheme)
    update.pluginAppTheme = null
    update.themeBeforePlugin = null
    if (base === 'dark' && settings.pluginAppThemeDark === undefined) {
      update.pluginAppThemeDark = BUNDLED_IDEA_THEME_ID
    } else if (base === 'light' && settings.pluginAppThemeLight === undefined) {
      update.pluginAppThemeLight = null
    }
  }
  if (retiredBy(settings.pluginAppThemeDark)) {
    update.pluginAppThemeDark = BUNDLED_IDEA_THEME_ID
  }
  if (retiredBy(settings.pluginAppThemeLight)) {
    update.pluginAppThemeLight = null
  }
  if (retiredBy(settings.editorThemeDark)) {
    update.editorThemeDark = BUNDLED_IDEA_THEME_ID
  }
  if (retiredBy(settings.editorThemeLight)) {
    update.editorThemeLight = 'light'
  }
  if (retiredBy(settings.terminalThemeDark)) {
    update.terminalThemeDark = BUNDLED_IDEA_THEME_TERMINAL_THEME_ID
  }
  if (retiredBy(settings.terminalThemeLight)) {
    update.terminalThemeLight = DEFAULT_TERMINAL_THEME_LIGHT
  }
  if (settings.terminalPluginPalettes !== undefined) {
    const normalized = normalizePluginTerminalPalettes(settings.terminalPluginPalettes)
    const kept = normalized.filter((palette) => !retiredBy(palette.id))
    const hadRetired =
      Array.isArray(settings.terminalPluginPalettes) &&
      settings.terminalPluginPalettes.some((palette) => {
        const id =
          typeof palette === 'object' && palette !== null && 'id' in palette ? palette.id : null
        return retiredBy(id)
      })
    if (hadRetired || kept.length !== normalized.length) {
      update.terminalPluginPalettes = kept
    }
  }
  return update
}

export function hasRetiredBundledThemeReferences(
  settings: RetiredBundledThemeSettingsInput,
  retiredPluginKeys: unknown
): boolean {
  return Object.keys(migrateRetiredBundledThemeSettings(settings, retiredPluginKeys)).length > 0
}

function ownedBy(id: string | null | undefined, pluginKey: string): boolean {
  return typeof id === 'string' && id.startsWith(`plugin:${pluginKey}/`)
}

/** Forgets an uninstalled plugin's theme choices so a reinstall does not quietly reapply them. */
export function pluginThemeSettingsAfterRemoval(
  settings: Pick<
    GlobalSettings,
    | 'theme'
    | 'terminalThemeDark'
    | 'terminalThemeLight'
    | 'pluginAppTheme'
    | 'pluginAppThemeLight'
    | 'pluginAppThemeDark'
    | 'editorThemeLight'
    | 'editorThemeDark'
    | 'pluginIconTheme'
    | 'themeBeforePlugin'
    | 'terminalPluginPalettes'
  >,
  pluginKey: string,
  options: { retiredBundledTheme?: boolean } = {}
): Partial<GlobalSettings> {
  const update: Partial<GlobalSettings> = {}
  const retiredBundledTheme =
    options.retiredBundledTheme === true && isRetiredBundledThemePluginKey(pluginKey)
  if (ownedBy(settings.pluginAppThemeLight, pluginKey)) {
    update.pluginAppThemeLight = null
  }
  if (ownedBy(settings.pluginAppThemeDark, pluginKey)) {
    update.pluginAppThemeDark = retiredBundledTheme ? BUNDLED_IDEA_THEME_ID : null
  }
  if (ownedBy(settings.pluginAppTheme, pluginKey)) {
    const legacyBase = retiredBundledThemeBase(settings.pluginAppTheme)
    update.pluginAppTheme = null
    update.themeBeforePlugin = null
    update.theme = settings.themeBeforePlugin ?? settings.theme
    if (retiredBundledTheme && legacyBase === 'dark' && settings.pluginAppThemeDark === undefined) {
      update.pluginAppThemeDark = BUNDLED_IDEA_THEME_ID
    } else if (
      retiredBundledTheme &&
      legacyBase === 'light' &&
      settings.pluginAppThemeLight === undefined
    ) {
      update.pluginAppThemeLight = null
    }
  }
  if (ownedBy(settings.editorThemeLight, pluginKey)) {
    update.editorThemeLight = retiredBundledTheme ? 'light' : null
  }
  if (ownedBy(settings.editorThemeDark, pluginKey)) {
    update.editorThemeDark = retiredBundledTheme ? BUNDLED_IDEA_THEME_ID : null
  }
  if (ownedBy(settings.pluginIconTheme, pluginKey)) {
    update.pluginIconTheme = null
  }
  if (ownedBy(settings.terminalThemeDark, pluginKey)) {
    update.terminalThemeDark = retiredBundledTheme ? BUNDLED_IDEA_THEME_TERMINAL_THEME_ID : ''
  }
  if (ownedBy(settings.terminalThemeLight, pluginKey)) {
    update.terminalThemeLight = retiredBundledTheme ? DEFAULT_TERMINAL_THEME_LIGHT : ''
  }
  if (settings.terminalPluginPalettes !== undefined) {
    const normalized = normalizePluginTerminalPalettes(settings.terminalPluginPalettes)
    const kept = normalized.filter((palette) => !ownedBy(palette.id, pluginKey))
    const hadOwned =
      Array.isArray(settings.terminalPluginPalettes) &&
      settings.terminalPluginPalettes.some((palette) =>
        ownedBy(
          typeof palette === 'object' && palette !== null && 'id' in palette ? palette.id : null,
          pluginKey
        )
      )
    if (hadOwned || kept.length !== normalized.length) {
      update.terminalPluginPalettes = kept
    }
  }
  return update
}
