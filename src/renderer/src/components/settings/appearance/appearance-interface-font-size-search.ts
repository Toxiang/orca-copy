import type { SettingsSearchEntry } from '../search/settings-search'
import { createLocalizedCatalog } from '@/i18n/localized-catalog'
import { translate } from '@/i18n/i18n'
import { translateSearchKeyword } from '../search/settings-search-keywords'

export const getInterfaceFontSizeEntries = createLocalizedCatalog((): SettingsSearchEntry[] => [
  {
    targetSectionId: 'appearance-interface-font-size',
    title: translate('settings.appearance.interfaceFontSize.title', 'Interface font size'),
    description: translate(
      'settings.appearance.interfaceFontSize.description',
      'Text size for menus, labels and panels. UI zoom scales the whole window instead.'
    ),
    keywords: [
      ...translateSearchKeyword('settings.appearance.interfaceFontSize.keywords.text', 'text'),
      ...translateSearchKeyword('settings.appearance.interfaceFontSize.keywords.size', 'size'),
      ...translateSearchKeyword(
        'settings.appearance.interfaceFontSize.keywords.accessibility',
        'accessibility'
      )
    ]
  }
])
