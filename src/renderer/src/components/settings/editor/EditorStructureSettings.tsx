import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import { resolveEditorIndentGuideMode } from '../../../../../shared/editor/editor-indent-guides'
import { translate } from '@/i18n/i18n'
import { createLocalizedCatalog } from '@/i18n/localized-catalog'
import { useTranslate } from '@/i18n/use-translate'
import {
  SettingsRow,
  SettingsSegmentedControl,
  SettingsSwitchRow
} from '../form-controls/SettingsFormControls'
import { GENERAL_SETTING_ANCHORS } from '../general/general-setting-anchors'
import { SearchableSetting } from '../section-layout/SearchableSetting'

export const getEditorStructureSearchEntries = createLocalizedCatalog(() => ({
  tagColors: {
    title: translate('settings.editor.tagDepthColors.title', 'Rainbow tags'),
    description: translate(
      'settings.editor.tagDepthColors.description',
      'Color HTML and XML tag names by nesting depth.'
    )
  },
  indentGuides: {
    title: translate('settings.editor.indentGuides.title', 'Indentation guides'),
    description: translate(
      'settings.editor.indentGuides.description',
      'Show indentation guides throughout the file or just on selected lines.'
    )
  }
}))

export function EditorStructureSettings({
  settings,
  updateSettings
}: {
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void
}): React.JSX.Element {
  const t = useTranslate()
  const { tagColors, indentGuides } = getEditorStructureSearchEntries()
  return (
    <>
      <SearchableSetting id={GENERAL_SETTING_ANCHORS.tagDepthColors} {...tagColors}>
        <SettingsSwitchRow
          label={tagColors.title}
          description={tagColors.description}
          checked={settings.editorTagDepthColors === true}
          onChange={(editorTagDepthColors) => updateSettings({ editorTagDepthColors })}
        />
      </SearchableSetting>
      <SearchableSetting id={GENERAL_SETTING_ANCHORS.indentGuides} {...indentGuides}>
        <SettingsRow
          label={indentGuides.title}
          description={indentGuides.description}
          control={
            <SettingsSegmentedControl
              ariaLabel={indentGuides.title}
              value={resolveEditorIndentGuideMode(settings.editorIndentGuides)}
              onChange={(editorIndentGuides) => updateSettings({ editorIndentGuides })}
              options={[
                { value: 'all', label: t('settings.editor.indentGuides.all', 'All') },
                {
                  value: 'selection',
                  label: t('settings.editor.indentGuides.selection', 'Selection')
                },
                { value: 'off', label: t('settings.editor.indentGuides.off', 'Off') }
              ]}
            />
          }
        />
      </SearchableSetting>
    </>
  )
}
