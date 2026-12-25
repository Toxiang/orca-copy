import type { editor } from 'monaco-editor'
import { COMBINED_DIFF_VIEWPORT_SELECTOR } from '../../combined-diff/scroll-viewport/combined-diff-viewport'

const PREVIEW_DELAY_MS = 220
const CONTEXT_LINES = 2
const MAX_LINE_LENGTH = 160

export function installDiffMinimapPreview(diff: editor.IStandaloneDiffEditor): void {
  const instance = diff.getModifiedEditor()
  const container = instance.getContainerDomNode()
  const owner = container.ownerDocument
  const node = owner.createElement('div')
  node.className = 'orca-diff-minimap-preview'
  let position: editor.IOverlayWidgetPositionCoordinates = { top: 0, left: 0 }
  const widget: editor.IOverlayWidget = {
    getId: () => 'orca.diffMinimapPreview',
    getDomNode: () => node,
    getPosition: () => ({ preference: position })
  }
  let shown = false
  let frame = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let pointer: { x: number; y: number; minimap: HTMLElement } | undefined
  let hoveredLine = 0

  const hide = (): void => {
    clearTimeout(timer)
    timer = undefined
    cancelAnimationFrame(frame)
    frame = 0
    hoveredLine = 0
    pointer = undefined
    owner.removeEventListener('scroll', hide, true)
    owner.removeEventListener('keydown', onKeyDown, true)
    if (shown) {
      shown = false
      instance.removeOverlayWidget(widget)
      node.remove()
    }
  }
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && !event.isComposing) {
      hide()
    }
  }

  const show = (expectedModel: editor.ITextModel, expectedVersion: number): void => {
    timer = undefined
    const model = instance.getModel()
    if (!pointer || model !== expectedModel || model.getVersionId() !== expectedVersion) {
      hide()
      return
    }
    const { x, y, minimap } = pointer
    const hit = instance.getMinimapHitAtClientPoint(x, y)
    const editorBounds = container.getBoundingClientRect()
    const viewport = container.closest(COMBINED_DIFF_VIEWPORT_SELECTOR)?.getBoundingClientRect()
    const minimapBounds = minimap.getBoundingClientRect()
    const layout = instance.getLayoutInfo()
    const scaleX = editorBounds.width / layout.width
    const scaleY = editorBounds.height / layout.height
    const availableLeft = Math.max(
      editorBounds.left + layout.contentLeft * scaleX,
      viewport?.left ?? 0
    )
    const right = minimapBounds.left - 8 * scaleX
    const width = Math.min(320, (right - availableLeft) / scaleX)
    const topLimit = Math.max(viewport?.top ?? 0, editorBounds.top)
    const bottomLimit = Math.min(
      viewport?.bottom ?? owner.documentElement.clientHeight,
      editorBounds.bottom
    )
    if (!hit || hit.lineNumber !== hoveredLine || !(width >= 144 && scaleY > 0)) {
      hide()
      return
    }

    const firstLine = Math.max(1, hit.lineNumber - CONTEXT_LINES)
    const lastLine = Math.min(model.getLineCount(), hit.lineNumber + CONTEXT_LINES)
    const estimatedHeight = (lastLine - firstLine + 1) * 20 + 18
    if (bottomLimit - topLimit < estimatedHeight * scaleY) {
      hide()
      return
    }
    const rows = owner.createDocumentFragment()
    for (let line = firstLine; line <= lastLine; line += 1) {
      const row = owner.createElement('div')
      row.className = 'orca-diff-minimap-preview-line'
      if (line === hit.lineNumber) {
        row.dataset.active = ''
      }
      const number = owner.createElement('span')
      number.textContent = String(line)
      const code = owner.createElement('code')
      const text = model.getLineContent(line)
      code.textContent = text.length > MAX_LINE_LENGTH ? `${text.slice(0, MAX_LINE_LENGTH)}…` : text
      row.append(number, code)
      rows.append(row)
    }
    node.replaceChildren(rows)
    node.style.width = `${width}px`
    const top = Math.max(
      topLimit,
      Math.min(y - (estimatedHeight * scaleY) / 2, bottomLimit - estimatedHeight * scaleY)
    )
    position = {
      top: (top - editorBounds.top) / scaleY,
      left: (right - editorBounds.left) / scaleX - width
    }
    if (shown) {
      instance.layoutOverlayWidget(widget)
    } else {
      shown = true
      instance.addOverlayWidget(widget)
    }
  }

  const track = (event: PointerEvent): void => {
    const target = event.target
    const minimap = target instanceof Element ? target.closest<HTMLElement>('.minimap') : null
    if (event.pointerType !== 'mouse' || event.buttons !== 0) {
      hide()
      return
    }
    if (!minimap) {
      const bounds = shown ? node.getBoundingClientRect() : null
      if (
        !bounds ||
        event.clientX < bounds.left ||
        event.clientX > bounds.right + 8 ||
        event.clientY < bounds.top ||
        event.clientY > bounds.bottom
      ) {
        hide()
      }
      return
    }
    pointer = { x: event.clientX, y: event.clientY, minimap }
    owner.addEventListener('keydown', onKeyDown, true)
    if (frame) {
      return
    }
    frame = requestAnimationFrame(() => {
      frame = 0
      if (!pointer) {
        return
      }
      const model = instance.getModel()
      const hit = instance.getMinimapHitAtClientPoint(pointer.x, pointer.y)
      if (!model || !hit) {
        hide()
        return
      }
      if (hit.lineNumber === hoveredLine) {
        return
      }
      hoveredLine = hit.lineNumber
      clearTimeout(timer)
      owner.addEventListener('scroll', hide, { capture: true, passive: true })
      const version = model.getVersionId()
      timer = setTimeout(() => show(model, version), shown ? 0 : PREVIEW_DELAY_MS)
    })
  }

  const listeners = new AbortController()
  const { signal } = listeners
  container.addEventListener('pointermove', track, { signal, passive: true })
  for (const event of ['pointerleave', 'pointerdown', 'pointercancel', 'wheel']) {
    container.addEventListener(event, hide, { signal, capture: true, passive: true })
  }
  const subscriptions = [
    instance.onDidScrollChange(hide),
    instance.onDidLayoutChange(hide),
    instance.onDidChangeConfiguration(hide),
    instance.onWillChangeModel(hide),
    instance.onDidChangeModel(hide),
    instance.onDidChangeModelContent(hide),
    instance.onDidChangeHiddenAreas(hide),
    instance.onDidContentSizeChange(hide),
    instance.onDidChangeViewZones(hide),
    diff.onDidChangeModel(hide),
    diff.onDidUpdateDiff(hide),
    instance.onDidBlurEditorWidget(hide)
  ]
  instance.onDidDispose(() => {
    hide()
    listeners.abort()
    for (const subscription of subscriptions) {
      subscription.dispose()
    }
  })
}
