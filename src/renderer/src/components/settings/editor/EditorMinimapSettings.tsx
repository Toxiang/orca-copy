import { useTranslate } from '@/i18n/use-translate'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import {
  DEFAULT_DIFF_MINIMAP_WIDTH_PX,
  DEFAULT_EDITOR_MINIMAP_WIDTH_PX,
  MAX_MINIMAP_WIDTH_PX,
  MIN_MINIMAP_WIDTH_PX,
  resolveMinimapWidthPx
} from '../../../../../shared/editor/editor-minimap'
import { NumberField, SettingsSwitchRow } from '../form-controls/SettingsFormControls'
import { GENERAL_SETTING_ANCHORS } from '../general/general-setting-anchors'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import {
  getGeneralEditorSettingKeywords,
  getMinimapWidthSearchEntries
} from './general-editor-search'

export function EditorMinimapSettings({
  settings,
  updateSettings
}: {
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void
}): React.JSX.Element {
  const t = useTranslate()
  const title = t('auto.components.settings.GeneralEditorSettingsSection.6690b1ffb9', 'Minimap')
  const description = t(
    'auto.components.settings.GeneralEditorSettingsSection.51161d1647',
    'Show the minimap overview in file and diff editors.'
  )
  const entries = getMinimapWidthSearchEntries()
  const widthFields = [
    {
      id: GENERAL_SETTING_ANCHORS.editorMinimapWidth,
      entry: entries.editor,
      key: 'editorMinimapWidthPx',
      defaultWidth: DEFAULT_EDITOR_MINIMAP_WIDTH_PX
    },
    {
      id: GENERAL_SETTING_ANCHORS.diffMinimapWidth,
      entry: entries.diff,
      key: 'diffMinimapWidthPx',
      defaultWidth: DEFAULT_DIFF_MINIMAP_WIDTH_PX
    }
  ] as const

  return (
    <>
      <SearchableSetting
        id={GENERAL_SETTING_ANCHORS.minimap}
        title={title}
        description={description}
        keywords={getGeneralEditorSettingKeywords(GENERAL_SETTING_ANCHORS.minimap)}
      >
        <SettingsSwitchRow
          label={title}
          description={description}
          checked={settings.editorMinimapEnabled}
          onChange={() => updateSettings({ editorMinimapEnabled: !settings.editorMinimapEnabled })}
        />
      </SearchableSetting>
      {widthFields.map(({ id, entry, key, defaultWidth }) => (
        <SearchableSetting key={id} id={id} {...entry}>
          <NumberField
            label={entry.title}
            description={entry.description}
            value={resolveMinimapWidthPx(settings[key], defaultWidth)}
            defaultValue={defaultWidth}
            min={MIN_MINIMAP_WIDTH_PX}
            max={MAX_MINIMAP_WIDTH_PX}
            integer
            suffix={t('auto.components.settings.editorTypography.fontSizeUnit', 'px')}
            onChange={(value) => updateSettings({ [key]: value })}
          />
        </SearchableSetting>
      ))}
    </>
  )
}
