import type { SettingsSearchEntry } from '../search/settings-search'
import { createLocalizedCatalog } from '@/i18n/localized-catalog'
import { translate } from '@/i18n/i18n'
import { translateSearchKeyword } from '../search/settings-search-keywords'

export const getUiMotionEntries = createLocalizedCatalog((): SettingsSearchEntry[] => [
  {
    targetSectionId: 'appearance-ui-motion',
    title: translate('settings.appearance.uiMotion.title', 'Interface animation length'),
    description: translate(
      'settings.appearance.uiMotion.description',
      'How long tab colours, workspace card expansion and search-hit highlights take. Empty keeps each effect original; 0 turns them off.'
    ),
    keywords: [
      ...translateSearchKeyword('settings.appearance.uiMotion.keywords.animation', 'animation'),
      ...translateSearchKeyword('settings.appearance.uiMotion.keywords.motion', 'motion'),
      ...translateSearchKeyword('settings.appearance.uiMotion.keywords.duration', 'duration'),
      ...translateSearchKeyword('settings.appearance.uiMotion.keywords.transition', 'transition')
    ]
  }
])
