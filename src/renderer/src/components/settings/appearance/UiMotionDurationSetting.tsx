import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import type { SettingsSearchEntry } from '../search/settings-search'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import { NumberField } from '../form-controls/SettingsFormControls'
import { useTranslate } from '@/i18n/use-translate'
import {
  DEFAULT_UI_MOTION_DURATION_MS,
  UI_MOTION_DURATION_MAX,
  UI_MOTION_DURATION_MIN,
  normalizeUiMotionDurationMs
} from '../../../../../shared/app-lifecycle/appearance/ui-motion'

export function UiMotionDurationSetting({
  entry,
  durationMs,
  updateSettings
}: {
  entry: SettingsSearchEntry | undefined
  durationMs: number | undefined
  updateSettings: (updates: Partial<GlobalSettings>) => void
}): React.JSX.Element {
  const t = useTranslate()
  const title = t('settings.appearance.uiMotion.title', 'Interface animation length')
  return (
    <SearchableSetting
      id={entry?.targetSectionId}
      title={title}
      description={entry?.description}
      keywords={entry?.keywords}
    >
      <NumberField
        label={title}
        description={entry?.description}
        value={normalizeUiMotionDurationMs(durationMs)}
        defaultValue={DEFAULT_UI_MOTION_DURATION_MS}
        min={UI_MOTION_DURATION_MIN}
        max={UI_MOTION_DURATION_MAX}
        step={20}
        integer
        suffix={t('settings.appearance.chat.milliseconds', 'ms')}
        onChange={(uiMotionDurationMs) => updateSettings({ uiMotionDurationMs })}
      />
    </SearchableSetting>
  )
}
