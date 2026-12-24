import { parse, type DefaultTreeAdapterTypes } from 'parse5'
import type { TagDepthRange } from './xml-tag-depth-ranges'

type Node = DefaultTreeAdapterTypes.Node

export function htmlTagDepthRanges(source: string): TagDepthRange[] {
  const document = parse(source, { sourceCodeLocationInfo: true })
  const ranges = new Map<number, TagDepthRange>()
  const stack: { node: Node; depth: number }[] = [{ node: document, depth: 0 }]
  while (stack.length > 0) {
    const { node, depth } = stack.pop()!
    if (!('childNodes' in node)) {
      continue
    }
    const location = 'tagName' in node ? node.sourceCodeLocation : null
    const startTag = location?.startTag
    for (const [tag, prefix] of [
      [startTag, 1],
      [startTag && location.endTag, 2]
    ] as const) {
      if (tag) {
        const start = tag.startOffset + prefix
        let end = start
        while (end < tag.endOffset && !/[\t\n\f\r />]/.test(source[end])) {
          end += 1
        }
        if (end > start && !ranges.has(start)) {
          ranges.set(start, { start, end, depth })
        }
      }
    }
    const childDepth = startTag ? depth + 1 : depth
    const children = 'content' in node ? node.content.childNodes : node.childNodes
    for (let index = children.length - 1; index >= 0; index -= 1) {
      stack.push({ node: children[index], depth: childDepth })
    }
  }
  return [...ranges.values()].sort((a, b) => a.start - b.start)
}
