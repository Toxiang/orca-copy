import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import type { SettingsSearchEntry } from '../search/settings-search'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import { NumberField } from '../form-controls/SettingsFormControls'
import { useTranslate } from '@/i18n/use-translate'
import {
  APP_FONT_SIZE_MAX,
  APP_FONT_SIZE_MIN,
  DEFAULT_APP_FONT_SIZE,
  normalizeAppFontSize
} from '../../../../../shared/app-lifecycle/appearance/app-font-size'

export function InterfaceFontSizeSetting({
  entry,
  fontSize,
  updateSettings,
  forceVisible = false
}: {
  entry: SettingsSearchEntry | undefined
  fontSize: number | undefined
  updateSettings: (updates: Partial<GlobalSettings>) => void
  forceVisible?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const title = t('settings.appearance.interfaceFontSize.title', 'Interface font size')
  return (
    <SearchableSetting
      id={entry?.targetSectionId}
      title={title}
      description={entry?.description}
      keywords={entry?.keywords}
      forceVisible={forceVisible}
    >
      <NumberField
        label={title}
        description={entry?.description}
        value={normalizeAppFontSize(fontSize)}
        defaultValue={DEFAULT_APP_FONT_SIZE}
        min={APP_FONT_SIZE_MIN}
        max={APP_FONT_SIZE_MAX}
        integer
        suffix={t('settings.appearance.chat.pixels', 'px')}
        onChange={(appFontSize) => updateSettings({ appFontSize })}
      />
    </SearchableSetting>
  )
}
