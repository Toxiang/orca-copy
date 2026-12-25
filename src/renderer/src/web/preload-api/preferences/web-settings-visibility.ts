import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import * as chatSettings from './web-native-chat-settings'
import {
  requireActiveEnvironmentOrNull,
  webRuntimeState
} from '../../runtime/client/web-runtime-session'
import { zcodePlanSiteOwner, settingsForZcodePlanSiteOwner } from './web-zcode-plan-site'

/** Projects host settings to the active environment's visibility ownership. */
export function settingsForActiveVisibilityOwner(
  settings: GlobalSettings,
  skillsPageOwner: string | null
): GlobalSettings {
  const environment = requireActiveEnvironmentOrNull()
  const ownedSettings = chatSettings.project(settingsForZcodePlanSiteOwner(settings, environment))
  ownedSettings.skillsPageAvailable =
    skillsPageOwner !== null && zcodePlanSiteOwner(environment) === skillsPageOwner
  if (!environment) {
    return ownedSettings
  }
  if (
    environment.id === webRuntimeState.worktreeVisibilityDefaultsRuntimeEnvironmentId &&
    webRuntimeState.worktreeVisibilityDefaultsRuntimeValue
  ) {
    return {
      ...ownedSettings,
      worktreeVisibilityDefaults: webRuntimeState.worktreeVisibilityDefaultsRuntimeValue
    }
  }
  const { worktreeVisibilityDefaults: _unsupported, ...supportedSettings } = ownedSettings
  return supportedSettings
}
