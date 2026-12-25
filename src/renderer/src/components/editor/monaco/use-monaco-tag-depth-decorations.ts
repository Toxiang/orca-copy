import { useEffect } from 'react'
import type { editor } from 'monaco-editor'
import type { TagDepthRange } from '@/lib/editor/markup/xml-tag-depth-ranges'
import TagDepthWorker from '@/lib/editor/markup/tag-depth.worker?worker'

const MAX_SOURCE_LENGTH = 512_000
const MAX_VISIBLE_DECORATIONS = 2_000
const CONTEXT_LINES = 20

function firstRangeAtOrAfter(ranges: TagDepthRange[], offset: number): number {
  let low = 0
  let high = ranges.length
  while (low < high) {
    const middle = (low + high) >>> 1
    if (ranges[middle].start < offset) {
      low = middle + 1
    } else {
      high = middle
    }
  }
  return low
}

export function useMonacoTagDepthDecorations(
  instance: editor.IStandaloneCodeEditor | null,
  enabled: boolean,
  path: string
): void {
  // oxlint-disable-next-line react-doctor/effect-needs-cleanup -- Cleanup clears the debounce timer, frame, worker and decorations.
  useEffect(() => {
    if (!instance || !enabled) {
      return
    }
    const decorations = instance.createDecorationsCollection()
    let worker: Worker | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    let frame = 0
    let generation = 0
    let pending = false
    let inFlight = false
    let ranges: TagDepthRange[] = []
    let painted = ''

    const render = (): void => {
      frame = 0
      const model = instance.getModel()
      if (!model || ranges.length === 0) {
        return
      }
      const visible = instance.getVisibleRanges().map((range) => ({
        first: Math.max(1, range.startLineNumber - CONTEXT_LINES),
        last: Math.min(model.getLineCount(), range.endLineNumber + CONTEXT_LINES)
      }))
      const key = visible.map(({ first, last }) => `${first}:${last}`).join(',')
      if (key === painted) {
        return
      }
      painted = key
      const next: editor.IModelDeltaDecoration[] = []
      let consumed = 0
      for (const { first, last } of visible) {
        const from = model.getOffsetAt({ lineNumber: first, column: 1 })
        const to = model.getOffsetAt({ lineNumber: last, column: model.getLineMaxColumn(last) })
        consumed = Math.max(consumed, firstRangeAtOrAfter(ranges, from))
        while (consumed < ranges.length && ranges[consumed].start < to) {
          if (next.length === MAX_VISIBLE_DECORATIONS) {
            break
          }
          const { start, end, depth } = ranges[consumed++]
          const startPosition = model.getPositionAt(start)
          const endPosition = model.getPositionAt(end)
          next.push({
            range: {
              startLineNumber: startPosition.lineNumber,
              startColumn: startPosition.column,
              endLineNumber: endPosition.lineNumber,
              endColumn: endPosition.column
            },
            options: {
              inlineClassName: `orca-tag-depth-${depth % 3}`
            }
          })
        }
      }
      decorations.set(next)
    }
    const scheduleRender = (): void => {
      if (!frame && ranges.length > 0) {
        frame = requestAnimationFrame(render)
      }
    }
    const parse = (): void => {
      if (inFlight || !pending) {
        return
      }
      pending = false
      const model = instance.getModel()
      const language = model?.getLanguageId()
      if (
        !model ||
        (language !== 'xml' && (language !== 'html' || /\.jspf?$/i.test(path))) ||
        model.getValueLength() > MAX_SOURCE_LENGTH
      ) {
        return
      }
      if (!worker) {
        worker = new TagDepthWorker()
        worker.onmessage = (event: MessageEvent<{ id: number; ranges: TagDepthRange[] }>) => {
          inFlight = false
          if (event.data.id === generation) {
            ranges = event.data.ranges
            scheduleRender()
          }
          if (timer === undefined) {
            parse()
          }
        }
        worker.onerror = () => {
          worker?.terminate()
          worker = undefined
          inFlight = false
          if (timer === undefined) {
            parse()
          }
        }
      }
      inFlight = true
      worker.postMessage({ id: generation, language, source: model.getValue() })
    }
    const invalidate = (): void => {
      generation += 1
      ranges = []
      painted = ''
      decorations.clear()
      pending = true
      clearTimeout(timer)
      timer = setTimeout(() => {
        timer = undefined
        parse()
      }, 120)
    }

    const subscriptions = [
      instance.onDidChangeModel(invalidate),
      instance.onDidChangeModelLanguage(invalidate),
      instance.onDidChangeModelContent(invalidate),
      instance.onDidChangeHiddenAreas(scheduleRender),
      instance.onDidScrollChange(scheduleRender),
      instance.onDidLayoutChange(scheduleRender)
    ]
    invalidate()
    return () => {
      for (const subscription of subscriptions) {
        subscription.dispose()
      }
      clearTimeout(timer)
      cancelAnimationFrame(frame)
      worker?.terminate()
      decorations.clear()
    }
  }, [instance, enabled, path])
}
