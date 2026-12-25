import {
  usePluginTerminalThemeStore,
  usePluginThemeStore
} from '@/store/plugins/appearance/plugin-themes'
import type { PluginThemeRegistration } from '../../../../shared/plugins/artifacts/plugin-theme-artifact'
import type { PluginTerminalThemeRegistration } from '../../../../shared/plugins/artifacts/plugin-terminal-theme-artifact'

// Why real artifacts: the gallery should be judged against the themes Orca actually bundles.
const appThemeFiles = import.meta.glob<{
  base: 'dark' | 'light'
  tokens: Record<string, string>
}>('../../../../../resources/plugins/launch/toxiang.gradianto-deep-ocean/themes/*.json', {
  eager: true,
  import: 'default'
})
const terminalThemeFiles = import.meta.glob<{
  mode: PluginTerminalThemeRegistration['mode']
  terminal: PluginTerminalThemeRegistration['terminal']
}>('../../../../../resources/plugins/launch/toxiang.gradianto-deep-ocean/terminal/*.json', {
  eager: true,
  import: 'default'
})
const manifests = import.meta.glob<{
  name: string
  contributes: {
    themes: { id: string; title: string }[]
    terminalThemes?: { id: string; title: string }[]
  }
}>('../../../../../resources/plugins/launch/toxiang.gradianto-deep-ocean/orca-plugin.json', {
  eager: true,
  import: 'default'
})

const fileId = (path: string): string =>
  path
    .split('/')
    .pop()!
    .replace(/\.json$/, '')
const pluginKey = (path: string): string => path.match(/launch\/([^/]+)\//)![1]
const manifestByPluginKey = new Map(
  Object.entries(manifests).map(([path, manifest]) => [pluginKey(path), manifest] as const)
)
const titles = new Map(
  Object.values(manifests).flatMap((manifest) =>
    [...manifest.contributes.themes, ...(manifest.contributes.terminalThemes ?? [])].map(
      (theme) => [theme.id, theme.title] as const
    )
  )
)
const titleCase = (id: string): string => titles.get(id) ?? id
const pluginName = (key: string): string => manifestByPluginKey.get(key)?.name ?? key

const appThemes: PluginThemeRegistration[] = Object.entries(appThemeFiles).map(([path, file]) => ({
  id: `plugin:${pluginKey(path)}/${fileId(path)}`,
  base: file.base,
  tokens: file.tokens,
  revision: '1',
  pluginKey: pluginKey(path),
  pluginName: pluginName(pluginKey(path)),
  label: titleCase(fileId(path))
}))
const terminalThemes: PluginTerminalThemeRegistration[] = Object.entries(terminalThemeFiles).map(
  ([path, file]) => ({
    id: `plugin:${pluginKey(path)}/${fileId(path)}`,
    pluginKey: pluginKey(path),
    pluginName: pluginName(pluginKey(path)),
    label: titleCase(fileId(path)),
    mode: file.mode,
    terminal: file.terminal
  })
)

export function seedPluginThemes(): void {
  usePluginThemeStore.setState({ entries: appThemes, loaded: true })
  usePluginTerminalThemeStore.setState({ entries: terminalThemes, loaded: true })
}
