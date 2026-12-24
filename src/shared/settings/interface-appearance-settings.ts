/** Interface chrome the plugin theme API cannot reach: UI text size and motion length. */
export type InterfaceAppearanceSettings = {
  /** Interface text size in px; absent means DEFAULT_APP_FONT_SIZE. */
  appFontSize?: number
  /** Interface animation length in ms; absent means DEFAULT_UI_MOTION_DURATION_MS. */
  uiMotionDurationMs?: number
}
