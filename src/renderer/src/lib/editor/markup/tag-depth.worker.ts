import { htmlTagDepthRanges } from './html-tag-depth-ranges'
import { xmlTagDepthRanges } from './xml-tag-depth-ranges'

self.onmessage = (
  event: MessageEvent<{ id: number; language: 'xml' | 'html'; source: string }>
) => {
  const { id, language, source } = event.data
  self.postMessage({
    id,
    ranges: language === 'html' ? htmlTagDepthRanges(source) : xmlTagDepthRanges(source)
  })
}
