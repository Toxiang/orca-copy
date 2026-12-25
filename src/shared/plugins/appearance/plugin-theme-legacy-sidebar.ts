import type { GlobalSettings } from '../../settings/global-settings-types'
import {
  MATCH_TERMINAL_APP_THEME,
  type AppThemeSlotSelection
} from './plugin-appearance-settings-types'

type MatchTerminalSidebarSettings = Partial<
  Pick<GlobalSettings, 'pluginAppThemeLight' | 'pluginAppThemeDark' | 'leftSidebarAppearanceMode'>
>

/** Whether stored settings carry the sidebar value from before the app theme slots existed (or
 *  from an older Orca that cleared the slots it didn't understand). */
export function hasLegacyMatchTerminalSidebar(settings: MatchTerminalSidebarSettings): boolean {
  return (
    settings.leftSidebarAppearanceMode === 'match-terminal' &&
    settings.pluginAppThemeLight !== MATCH_TERMINAL_APP_THEME &&
    settings.pluginAppThemeDark !== MATCH_TERMINAL_APP_THEME
  )
}

/**
 * Keeps the sidebar's "Match Terminal" value in step with the app theme slots. Older Orca only
 * reads the sidebar value, so it is written while a slot matches the terminal; a legacy write of
 * it fills the empty slots, and a slot holding a plugin theme keeps it.
 */
export function syncLegacyMatchTerminalSidebar(
  settings: MatchTerminalSidebarSettings,
  legacyWrite: boolean
): MatchTerminalSidebarSettings {
  const slot = (
    value: AppThemeSlotSelection | null | undefined
  ): AppThemeSlotSelection | null | undefined =>
    value !== undefined ? value : legacyWrite ? MATCH_TERMINAL_APP_THEME : undefined
  const pluginAppThemeLight = slot(settings.pluginAppThemeLight)
  const pluginAppThemeDark = slot(settings.pluginAppThemeDark)
  const matches =
    pluginAppThemeLight === MATCH_TERMINAL_APP_THEME ||
    pluginAppThemeDark === MATCH_TERMINAL_APP_THEME
  return {
    ...(pluginAppThemeLight !== undefined ? { pluginAppThemeLight } : {}),
    ...(pluginAppThemeDark !== undefined ? { pluginAppThemeDark } : {}),
    leftSidebarAppearanceMode:
      settings.leftSidebarAppearanceMode === 'tinted'
        ? 'tinted'
        : matches
          ? 'match-terminal'
          : 'default'
  }
}

/** The settings write that keeps the sidebar value in step; empty when it touches neither. */
export function legacyMatchTerminalSidebarWrite(
  current: MatchTerminalSidebarSettings,
  updates: Partial<GlobalSettings>
): Partial<GlobalSettings> {
  if (
    !('pluginAppThemeLight' in updates) &&
    !('pluginAppThemeDark' in updates) &&
    !('leftSidebarAppearanceMode' in updates)
  ) {
    return {}
  }
  // Why slots absent: a full-settings write carries the mirror next to the slots it chose.
  const legacyWrite =
    updates.leftSidebarAppearanceMode === 'match-terminal' &&
    !('pluginAppThemeLight' in updates) &&
    !('pluginAppThemeDark' in updates)
  return syncLegacyMatchTerminalSidebar({ ...current, ...updates }, legacyWrite)
}
