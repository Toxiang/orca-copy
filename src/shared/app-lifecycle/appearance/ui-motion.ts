/** Interface animation length in ms; 0 turns tab, panel and search-reveal transitions off. */
export const DEFAULT_UI_MOTION_DURATION_MS = 160
export const UI_MOTION_DURATION_MIN = 0
export const UI_MOTION_DURATION_MAX = 400

export function normalizeUiMotionDurationMs(value: unknown): number {
  const ms =
    typeof value === 'number' && Number.isFinite(value)
      ? Math.round(value)
      : DEFAULT_UI_MOTION_DURATION_MS
  return Math.min(UI_MOTION_DURATION_MAX, Math.max(UI_MOTION_DURATION_MIN, ms))
}
