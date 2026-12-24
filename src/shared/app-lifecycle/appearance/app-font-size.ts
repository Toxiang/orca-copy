/** Interface text size in px, independent of UI zoom (IDEA's UI font size). */
export const DEFAULT_APP_FONT_SIZE = 14
export const APP_FONT_SIZE_MIN = 12
export const APP_FONT_SIZE_MAX = 20

/** Clamps a stored or typed value so a corrupt profile never reaches the text scale. */
export function normalizeAppFontSize(value: unknown): number {
  const size =
    typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : DEFAULT_APP_FONT_SIZE
  return Math.min(APP_FONT_SIZE_MAX, Math.max(APP_FONT_SIZE_MIN, size))
}
