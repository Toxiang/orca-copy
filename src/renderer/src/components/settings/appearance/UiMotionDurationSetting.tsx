import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import type { SettingsSearchEntry } from '../search/settings-search'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import { NumberField } from '../form-controls/SettingsFormControls'
import { useTranslate } from '@/i18n/use-translate'
import {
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
  const stored =
    typeof durationMs === 'number' && Number.isFinite(durationMs)
      ? normalizeUiMotionDurationMs(durationMs)
      : undefined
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
        value={stored}
        min={UI_MOTION_DURATION_MIN}
        max={UI_MOTION_DURATION_MAX}
        step={20}
        integer
        suffix={t('settings.appearance.chat.milliseconds', 'ms')}
        placeholder={t('settings.appearance.uiMotion.original', 'Original')}
        onClear={() => updateSettings({ uiMotionDurationMs: undefined })}
        onChange={(uiMotionDurationMs) => updateSettings({ uiMotionDurationMs })}
      />
    </SearchableSetting>
  )
}
