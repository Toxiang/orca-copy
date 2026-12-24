import { normalizeUiMotionDurationMs } from '../../../../shared/app-lifecycle/appearance/ui-motion'

/** Why: unset keeps each effect's legacy timing, so only an explicit setting writes the root. */
export function applyUiMotionDurationMs(value: unknown): void {
  const root = document.documentElement
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    root.style.removeProperty('--ui-motion-duration')
    root.removeAttribute('data-ui-motion')
    return
  }
  const ms = normalizeUiMotionDurationMs(value)
  root.style.setProperty('--ui-motion-duration', `${ms}ms`)
  root.setAttribute('data-ui-motion', ms > 0 ? 'on' : 'off')
}
