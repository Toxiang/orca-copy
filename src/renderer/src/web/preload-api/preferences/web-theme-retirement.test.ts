// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { SETTINGS_STORAGE_KEY } from '../web-storage'
import { getStoredSettings } from './web-preferences-store'
import {
  migrateRetiredWebThemeSettings,
  readRetiredThemeFactsForEnvironment,
  rememberRetiredThemeFactsForEnvironment,
  withHostRetiredBundledThemes
} from './web-preference-normalization'
import { getDefaultSettings } from '../../../../../shared/orca-profiles/constants'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import type { StoredWebRuntimeEnvironment } from '../../pairing/web-runtime-environment'
import { webRuntimeState } from '../../runtime/client/web-runtime-session'

const GRADIANTO = 'plugin:toxiang.gradianto-deep-ocean/gradianto-deep-ocean' as const
const OLD_GITHUB_KEY = 'stablyai.orca-github-vscode-theme' as const
const OLD_GITHUB = 'plugin:stablyai.orca-github-vscode-theme/github-dark-default' as const
const VALID_THIRD_PARTY = {
  id: 'plugin:acme.other/other-dark' as const,
  colors: { background: '#111827', foreground: '#f3f4f6', black: '#000000' }
}
const OLD_PALETTE = {
  id: OLD_GITHUB,
  colors: { background: '#0d1117', foreground: '#e6edf3', black: '#000000' }
}

function makeHostEnvironment(id: string): StoredWebRuntimeEnvironment {
  return {
    id,
    name: id,
    createdAt: 1,
    updatedAt: 1,
    pairingRevision: 1,
    lastUsedAt: 1,
    runtimeId: `runtime-${id}`,
    preferredEndpointId: `endpoint-${id}`,
    endpoints: [
      {
        id: `endpoint-${id}`,
        kind: 'websocket',
        label: 'Local',
        endpoint: `ws://127.0.0.1/${id}`,
        deviceToken: `token-${id}`,
        publicKeyB64: 'AAAA'
      }
    ]
  }
}

function activateHost(environmentId: string | null): void {
  webRuntimeState.activeEnvironment =
    environmentId === null ? null : makeHostEnvironment(environmentId)
}

function storedOldSettings(): Record<string, unknown> {
  return {
    theme: 'dark',
    pluginAppThemeDark: OLD_GITHUB,
    editorThemeDark: OLD_GITHUB,
    terminalThemeDark: OLD_GITHUB,
    terminalPluginPalettes: [OLD_PALETTE],
    appFontSize: 16
  }
}

describe('web retired bundled theme migration', () => {
  beforeEach(() => {
    activateHost('host-a')
  })

  afterEach(() => {
    activateHost(null)
    window.localStorage.clear()
  })

  it('preserves a same-id marketplace local choice when the host has no retirement fact', () => {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(storedOldSettings()))
    const settings = getStoredSettings()
    expect(settings).toMatchObject({
      pluginAppThemeDark: OLD_GITHUB,
      editorThemeDark: OLD_GITHUB,
      terminalThemeDark: OLD_GITHUB,
      terminalPluginPalettes: [OLD_PALETTE],
      appFontSize: 16
    })
    expect(settings).not.toHaveProperty('retiredBundledThemePlugins')
  })

  it('migrates previously retired bundled host-local preferences and persists palette cleanup', () => {
    activateHost('host-a')
    rememberRetiredThemeFactsForEnvironment('host-a', [OLD_GITHUB_KEY])
    window.localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({
        ...storedOldSettings(),
        pluginAppThemeLight: `plugin:${OLD_GITHUB_KEY}/github-light-default`,
        editorThemeLight: `plugin:${OLD_GITHUB_KEY}/github-light-default`,
        terminalThemeLight: `plugin:${OLD_GITHUB_KEY}/github-light-default`,
        terminalPluginPalettes: [
          OLD_PALETTE,
          VALID_THIRD_PARTY,
          null,
          { id: 'plugin:acme.other/broken', colors: { background: 'nope' } }
        ]
      })
    )
    const settings = getStoredSettings()
    expect(settings).toMatchObject({
      pluginAppThemeDark: GRADIANTO,
      pluginAppThemeLight: null,
      editorThemeDark: GRADIANTO,
      editorThemeLight: 'light',
      terminalThemeDark: GRADIANTO,
      terminalThemeLight: 'Builtin Tango Light',
      terminalPluginPalettes: [VALID_THIRD_PARTY],
      appFontSize: 16
    })
    expect(settings).not.toHaveProperty('retiredBundledThemePlugins')
    const persisted = JSON.parse(window.localStorage.getItem(SETTINGS_STORAGE_KEY) ?? '{}')
    expect(persisted).toMatchObject({
      pluginAppThemeDark: GRADIANTO,
      terminalPluginPalettes: [VALID_THIRD_PARTY]
    })
    expect(persisted).not.toHaveProperty('retiredBundledThemePlugins')
  })

  it('does not apply one host retirement fact to browser preferences while another host is active', () => {
    rememberRetiredThemeFactsForEnvironment('host-a', [OLD_GITHUB_KEY])
    expect(readRetiredThemeFactsForEnvironment('host-a')).toEqual([OLD_GITHUB_KEY])
    expect(readRetiredThemeFactsForEnvironment('host-b')).toEqual([])
    activateHost('host-b')
    window.localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({
        ...storedOldSettings(),
        terminalPluginPalettes: [OLD_PALETTE, VALID_THIRD_PARTY]
      })
    )

    expect(getStoredSettings()).toMatchObject({
      pluginAppThemeDark: OLD_GITHUB,
      editorThemeDark: OLD_GITHUB,
      terminalThemeDark: OLD_GITHUB,
      terminalPluginPalettes: [OLD_PALETTE, VALID_THIRD_PARTY]
    })

    activateHost('host-a')
    expect(getStoredSettings()).toMatchObject({
      pluginAppThemeDark: GRADIANTO,
      editorThemeDark: GRADIANTO,
      terminalThemeDark: GRADIANTO,
      terminalPluginPalettes: [VALID_THIRD_PARTY]
    })
    expect(readRetiredThemeFactsForEnvironment('host-b')).toEqual([])
  })

  it('uses host retirement facts for browser-local legacy slots with modern-slot precedence', () => {
    const base: Partial<GlobalSettings> = {
      pluginAppTheme: OLD_GITHUB,
      themeBeforePlugin: 'dark',
      theme: 'dark',
      appFontSize: 16
    }
    expect(
      migrateRetiredWebThemeSettings(
        { ...base, pluginAppThemeDark: 'plugin:acme.other/other-dark' },
        [OLD_GITHUB_KEY]
      )
    ).toEqual({
      pluginAppTheme: null,
      themeBeforePlugin: null
    })
    expect(
      migrateRetiredWebThemeSettings({ ...base, pluginAppThemeDark: 'match-terminal' }, [
        OLD_GITHUB_KEY
      ])
    ).toEqual({
      pluginAppTheme: null,
      themeBeforePlugin: null
    })
    expect(
      migrateRetiredWebThemeSettings({ ...base, pluginAppThemeDark: null }, [OLD_GITHUB_KEY])
    ).toEqual({
      pluginAppTheme: null,
      themeBeforePlugin: null
    })
    expect(migrateRetiredWebThemeSettings(base, [OLD_GITHUB_KEY])).toEqual({
      pluginAppTheme: null,
      themeBeforePlugin: null,
      pluginAppThemeDark: GRADIANTO
    })
  })

  it('applies newly synced host retirement facts to existing browser-local choices', () => {
    const base: GlobalSettings = {
      ...getDefaultSettings('~'),
      pluginAppThemeDark: OLD_GITHUB,
      editorThemeDark: OLD_GITHUB,
      terminalPluginPalettes: [OLD_PALETTE, VALID_THIRD_PARTY]
    }
    expect(withHostRetiredBundledThemes(base, [OLD_GITHUB_KEY])).toMatchObject({
      pluginAppThemeDark: GRADIANTO,
      editorThemeDark: GRADIANTO,
      terminalPluginPalettes: [VALID_THIRD_PARTY]
    })
  })
})
