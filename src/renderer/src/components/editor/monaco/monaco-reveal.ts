import type React from 'react'
import type { editor } from 'monaco-editor'
import { computeMonacoRevealRange } from './monaco-reveal-range'
import { readPrefersReducedMotion } from '@/hooks/theme/usePrefersReducedMotion'
import { useAppStore } from '@/store/index'
import { normalizeUiMotionDurationMs } from '../../../../../shared/app-lifecycle/appearance/ui-motion'

export const MAX_REVEAL_CONTENT_WAIT_FRAMES = 120

// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: ScrollType.Immediate is the enum value 1, and a value import would bundle monaco here.
const SCROLL_TYPE_IMMEDIATE = 1 as editor.ScrollType

/** Reduced motion or an explicit 0 lands the match instantly instead of gliding for Monaco's 125ms. */
function revealScrollType(): editor.ScrollType | undefined {
  if (readPrefersReducedMotion()) {
    return SCROLL_TYPE_IMMEDIATE
  }
  const stored = useAppStore.getState().settings?.uiMotionDurationMs
  if (typeof stored !== 'number' || normalizeUiMotionDurationMs(stored) > 0) {
    return undefined
  }
  return SCROLL_TYPE_IMMEDIATE
}

/** Share mount/live reveal behavior: select and center the match, then briefly highlight it. */
export function performReveal(
  ed: editor.IStandaloneCodeEditor,
  line: number,
  column: number,
  matchLength: number,
  clearTransientRevealHighlight: () => void,
  revealDecorationRef: React.RefObject<editor.IEditorDecorationsCollection | null>,
  revealHighlightTimerRef: React.RefObject<ReturnType<typeof setTimeout> | null>,
  canFocus?: () => boolean
): void {
  const model = ed.getModel()
  if (!model) {
    if (canFocus?.() !== false) {
      ed.focus()
    }
    return
  }

  const range = computeMonacoRevealRange({
    line,
    column,
    matchLength,
    maxLine: model.getLineCount(),
    lineMaxColumn: model.getLineMaxColumn(Math.min(Math.max(1, line), model.getLineCount()))
  })
  const shouldHighlight = matchLength > 0
  const scrollType = revealScrollType()

  ed.setPosition({ lineNumber: range.startLineNumber, column: range.startColumn })
  if (shouldHighlight) {
    ed.setSelection(range)
    ed.revealRangeInCenter(range, scrollType)
  } else {
    ed.setSelection({
      startLineNumber: range.startLineNumber,
      startColumn: range.startColumn,
      endLineNumber: range.startLineNumber,
      endColumn: range.startColumn
    })
    ed.revealPositionInCenter(
      { lineNumber: range.startLineNumber, column: range.startColumn },
      scrollType
    )
  }

  clearTransientRevealHighlight()
  if (shouldHighlight) {
    revealDecorationRef.current = ed.createDecorationsCollection([
      {
        range,
        options: {
          inlineClassName: 'monaco-search-result-highlight',
          stickiness: 1
        }
      }
    ])
    revealHighlightTimerRef.current = setTimeout(() => {
      revealDecorationRef.current?.clear()
      revealDecorationRef.current = null
      revealHighlightTimerRef.current = null
    }, 1200)
  }

  if (canFocus?.() !== false) {
    ed.focus()
  }
}
