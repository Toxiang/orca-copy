import { describe, expect, it } from 'vitest'
import {
  hasRetiredBundledThemeReferences,
  migrateRetiredBundledThemeSettings,
  pluginThemeSettingsAfterRemoval
} from './plugin-theme-settings'
import { DEFAULT_TERMINAL_THEME_LIGHT } from '../../terminal-themes/terminal-theme-defaults'

const GRADIANTO = 'plugin:toxiang.gradianto-deep-ocean/gradianto-deep-ocean'
const OLD_GITHUB = 'plugin:stablyai.orca-github-vscode-theme'
const OLD_VSCODE = 'plugin:stablyai.orca-vscode-default-themes'
const RETIRED_KEYS = ['stablyai.orca-github-vscode-theme', 'stablyai.orca-vscode-default-themes']
type MigrationInput = Parameters<typeof migrateRetiredBundledThemeSettings>[0]
type RemovalSettings = Parameters<typeof pluginThemeSettingsAfterRemoval>[0]

const validThirdPartyPalette = {
  id: 'plugin:acme.other/other-dark' as const,
  colors: { background: '#111827', foreground: '#f3f4f6', black: '#000000' }
}

describe('retired bundled theme migration', () => {
  it('maps only actually retired bundled plugin choices and normalizes the remaining palettes', () => {
    const settings: MigrationInput = JSON.parse(
      JSON.stringify({
        pluginAppThemeDark: `${OLD_VSCODE}/vs-code-dark`,
        pluginAppThemeLight: `${OLD_GITHUB}/github-light-default`,
        editorThemeDark: `${OLD_VSCODE}/vs-code-dark-modern`,
        editorThemeLight: `${OLD_GITHUB}/github-light-default`,
        terminalThemeDark: `${OLD_GITHUB}/github-dark-default`,
        terminalThemeLight: `${OLD_GITHUB}/github-light-default`,
        terminalPluginPalettes: [
          { id: `${OLD_GITHUB}/github-dark-default`, colors: { background: '#0d1117' } },
          validThirdPartyPalette,
          null,
          { id: 'not-a-plugin-id', colors: { background: '#000000' } },
          { id: 'plugin:acme.other/broken', colors: { background: 'nope' } }
        ]
      })
    )

    expect(migrateRetiredBundledThemeSettings(settings, RETIRED_KEYS)).toEqual({
      pluginAppThemeDark: GRADIANTO,
      pluginAppThemeLight: null,
      editorThemeDark: GRADIANTO,
      editorThemeLight: 'light',
      terminalThemeDark: GRADIANTO,
      terminalThemeLight: DEFAULT_TERMINAL_THEME_LIGHT,
      terminalPluginPalettes: [validThirdPartyPalette]
    })
    expect(hasRetiredBundledThemeReferences(settings, RETIRED_KEYS)).toBe(true)
  })

  it('preserves a same-id marketplace install and explicit third-party/Match Terminal choices', () => {
    const settings: MigrationInput = {
      pluginAppThemeDark: `${OLD_GITHUB}/github-dark-default`,
      pluginAppThemeLight: 'match-terminal',
      editorThemeDark: 'plugin:acme.other/other-dark',
      terminalThemeDark: 'Dracula',
      terminalPluginPalettes: [validThirdPartyPalette]
    }

    expect(migrateRetiredBundledThemeSettings(settings, [])).toEqual({})
    expect(migrateRetiredBundledThemeSettings(settings, ['acme.other'])).toEqual({})
    expect(migrateRetiredBundledThemeSettings(settings, RETIRED_KEYS)).toEqual({
      pluginAppThemeDark: GRADIANTO
    })
    expect(hasRetiredBundledThemeReferences(settings, [])).toBe(false)
  })

  it.each([
    [
      'explicit plugin theme',
      { pluginAppThemeDark: 'plugin:acme.other/other-dark' },
      { pluginAppTheme: null, themeBeforePlugin: null }
    ],
    [
      'match-terminal',
      { pluginAppThemeDark: 'match-terminal' },
      { pluginAppTheme: null, themeBeforePlugin: null }
    ],
    [
      'explicit null',
      { pluginAppThemeDark: null },
      { pluginAppTheme: null, themeBeforePlugin: null }
    ],
    [
      'missing modern slot',
      {},
      { pluginAppTheme: null, themeBeforePlugin: null, pluginAppThemeDark: GRADIANTO }
    ]
  ] as const)(
    'uses the retired legacy single slot only when the modern slot is missing: %s',
    (_case, modernSlots, expected) => {
      const settings: MigrationInput = {
        pluginAppTheme: `${OLD_GITHUB}/github-dark-default`,
        themeBeforePlugin: 'dark',
        ...modernSlots
      }
      expect(migrateRetiredBundledThemeSettings(settings, RETIRED_KEYS)).toEqual(expected)
    }
  )
})

describe('retired bundled theme retirement cleanup', () => {
  it('falls back to Gradianto only for an actual bundled retirement and normalizes palettes', () => {
    const settings: RemovalSettings = JSON.parse(
      JSON.stringify({
        theme: 'dark',
        pluginAppThemeDark: `${OLD_GITHUB}/github-dark-default`,
        pluginAppThemeLight: `${OLD_GITHUB}/github-light-default`,
        editorThemeDark: `${OLD_GITHUB}/github-dark-default`,
        editorThemeLight: `${OLD_GITHUB}/github-light-default`,
        terminalThemeDark: `${OLD_GITHUB}/github-dark-default`,
        terminalThemeLight: `${OLD_GITHUB}/github-light-default`,
        pluginIconTheme: null,
        pluginAppTheme: null,
        themeBeforePlugin: null,
        terminalPluginPalettes: [
          { id: `${OLD_GITHUB}/github-dark-default`, colors: { background: '#0d1117' } },
          validThirdPartyPalette,
          null,
          { id: 'plugin:acme.other/broken', colors: { background: 'nope' } }
        ]
      })
    )

    expect(
      pluginThemeSettingsAfterRemoval(settings, 'stablyai.orca-github-vscode-theme', {
        retiredBundledTheme: true
      })
    ).toEqual({
      pluginAppThemeDark: GRADIANTO,
      pluginAppThemeLight: null,
      editorThemeDark: GRADIANTO,
      editorThemeLight: 'light',
      terminalThemeDark: GRADIANTO,
      terminalThemeLight: DEFAULT_TERMINAL_THEME_LIGHT,
      terminalPluginPalettes: [validThirdPartyPalette]
    })
  })

  it('does not apply the bundled fallback to a same-id marketplace install removal', () => {
    const settings: RemovalSettings = {
      theme: 'dark',
      pluginAppThemeDark: `${OLD_GITHUB}/github-dark-default`,
      pluginAppThemeLight: `${OLD_GITHUB}/github-light-default`,
      editorThemeDark: `${OLD_GITHUB}/github-dark-default`,
      editorThemeLight: `${OLD_GITHUB}/github-light-default`,
      terminalThemeDark: `${OLD_GITHUB}/github-dark-default`,
      terminalThemeLight: `${OLD_GITHUB}/github-light-default`,
      pluginIconTheme: null,
      pluginAppTheme: null,
      themeBeforePlugin: null,
      terminalPluginPalettes: [validThirdPartyPalette]
    }

    expect(pluginThemeSettingsAfterRemoval(settings, 'stablyai.orca-github-vscode-theme')).toEqual({
      pluginAppThemeDark: null,
      pluginAppThemeLight: null,
      editorThemeDark: null,
      editorThemeLight: null,
      terminalThemeDark: '',
      terminalThemeLight: ''
    })
  })

  it.each([
    ['explicit plugin theme', { pluginAppThemeDark: 'plugin:acme.other/other-dark' }, {}],
    ['match-terminal', { pluginAppThemeDark: 'match-terminal' }, {}],
    ['explicit null', { pluginAppThemeDark: null }, {}],
    ['missing modern slot', {}, { pluginAppThemeDark: GRADIANTO }]
  ] as const)(
    'keeps an explicit modern slot during retirement cleanup: %s',
    (_case, modernSlots, expectedSlots) => {
      const settings: RemovalSettings = {
        theme: 'dark',
        pluginAppTheme: `${OLD_GITHUB}/github-dark-default`,
        themeBeforePlugin: 'dark',
        pluginAppThemeLight: null,
        editorThemeLight: null,
        editorThemeDark: null,
        terminalThemeDark: '',
        terminalThemeLight: '',
        pluginIconTheme: null,
        terminalPluginPalettes: [],
        ...modernSlots
      }
      const update = pluginThemeSettingsAfterRemoval(
        settings,
        'stablyai.orca-github-vscode-theme',
        { retiredBundledTheme: true }
      )
      expect(update).toMatchObject({
        pluginAppTheme: null,
        themeBeforePlugin: null,
        ...expectedSlots
      })
      if ('pluginAppThemeDark' in modernSlots) {
        expect({ ...settings, ...update }).toMatchObject({
          pluginAppThemeDark: modernSlots.pluginAppThemeDark
        })
        expect(update).not.toHaveProperty('pluginAppThemeDark')
      }
    }
  )

  it('clears choices to defaults when an ordinary plugin is removed', () => {
    const settings: RemovalSettings = {
      theme: 'dark',
      pluginAppThemeDark: 'plugin:acme.other/other-dark',
      pluginAppThemeLight: 'plugin:acme.other/other-light',
      editorThemeDark: 'plugin:acme.other/other-dark',
      editorThemeLight: 'plugin:acme.other/other-light',
      terminalThemeDark: 'plugin:acme.other/other-terminal',
      terminalThemeLight: 'plugin:acme.other/other-terminal-light',
      pluginIconTheme: 'plugin:acme.other/other-icons',
      pluginAppTheme: null,
      themeBeforePlugin: null,
      terminalPluginPalettes: []
    }

    expect(pluginThemeSettingsAfterRemoval(settings, 'acme.other')).toEqual({
      pluginAppThemeDark: null,
      pluginAppThemeLight: null,
      editorThemeDark: null,
      editorThemeLight: null,
      terminalThemeDark: '',
      terminalThemeLight: '',
      pluginIconTheme: null
    })
  })
})
