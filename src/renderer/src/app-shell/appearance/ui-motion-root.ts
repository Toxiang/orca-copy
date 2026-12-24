import {
  DEFAULT_UI_MOTION_DURATION_MS,
  normalizeUiMotionDurationMs
} from '../../../../shared/app-lifecycle/appearance/ui-motion'

/** Why: the CSS fallback carries the default, so an untouched profile writes nothing to the root. */
export function applyUiMotionDurationMs(value: unknown): void {
  const style = document.documentElement.style
  const ms = normalizeUiMotionDurationMs(value)
  if (ms === DEFAULT_UI_MOTION_DURATION_MS) {
    style.removeProperty('--ui-motion-ms')
  } else {
    style.setProperty('--ui-motion-ms', String(ms))
  }
}
