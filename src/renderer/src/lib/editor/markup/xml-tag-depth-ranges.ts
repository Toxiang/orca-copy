export type TagDepthRange = { start: number; end: number; depth: number }

const nameStart =
  'A-Za-z_:\u00c0-\u00d6\u00d8-\u00f6\u00f8-\u02ff\u0370-\u037d\u037f-\u1fff\u200c-\u200d\u2070-\u218f\u2c00-\u2fef\u3001-\ud7ff\uf900-\ufdcf\ufdf0-\ufffd\\u{10000}-\\u{effff}'
const xmlNamePattern = new RegExp(
  `[${nameStart}][${nameStart}0-9.\\-\u00b7\u0300-\u036f\u203f-\u2040]*`,
  'uy'
)

function endOfMarkup(source: string, start: number, declaration: boolean): number {
  let quote = ''
  let subsetDepth = 0
  for (let index = start; index < source.length; index += 1) {
    const char = source[index]
    if (quote) {
      if (char === quote) {
        quote = ''
      }
    } else if (char === '"' || char === "'") {
      quote = char
    } else if (declaration && source.startsWith('<!--', index)) {
      const end = source.indexOf('-->', index + 4)
      if (end === -1) {
        return -1
      }
      index = end + 2
    } else if (declaration && source.startsWith('<?', index)) {
      const end = source.indexOf('?>', index + 2)
      if (end === -1) {
        return -1
      }
      index = end + 1
    } else if (declaration && char === '[') {
      subsetDepth += 1
    } else if (declaration && char === ']') {
      subsetDepth = Math.max(0, subsetDepth - 1)
    } else if (char === '>' && subsetDepth === 0) {
      return index + 1
    } else if (!declaration && char === '<') {
      return index
    }
  }
  return -1
}

export function xmlTagDepthRanges(source: string): TagDepthRange[] {
  const ranges: TagDepthRange[] = []
  const stack: string[] = []
  const activeNames = new Map<string, number[]>()
  let cursor = 0
  while (cursor < source.length) {
    const tag = source.indexOf('<', cursor)
    if (tag === -1) {
      break
    }
    const special = source.startsWith('<!--', tag)
      ? { prefix: 4, end: '-->' }
      : source.startsWith('<![CDATA[', tag)
        ? { prefix: 9, end: ']]>' }
        : source.startsWith('<?', tag)
          ? { prefix: 2, end: '?>' }
          : null
    if (special) {
      const end = source.indexOf(special.end, tag + special.prefix)
      if (end === -1) {
        break
      }
      cursor = end + special.end.length
      continue
    }
    if (source.startsWith('<!', tag)) {
      cursor = endOfMarkup(source, tag + 2, true)
      if (cursor === -1) {
        break
      }
      continue
    }

    const closing = source[tag + 1] === '/'
    const start = tag + (closing ? 2 : 1)
    xmlNamePattern.lastIndex = start
    const name = xmlNamePattern.exec(source)?.[0]
    if (!name) {
      cursor = start
      continue
    }
    const end = start + name.length
    cursor = endOfMarkup(source, end, false)
    if (cursor === -1) {
      break
    }
    if (source[cursor - 1] !== '>') {
      continue
    }
    if (closing) {
      if (source.slice(end, cursor - 1).trim()) {
        continue
      }
      const depth = activeNames.get(name)?.at(-1)
      if (depth === undefined) {
        continue
      }
      ranges.push({ start, end, depth })
      while (stack.length > depth) {
        const closed = stack.pop()!
        const depths = activeNames.get(closed)!
        depths.pop()
        if (depths.length === 0) {
          activeNames.delete(closed)
        }
      }
      continue
    }
    if (!/[\t\n\r />]/.test(source[end])) {
      continue
    }
    ranges.push({ start, end, depth: stack.length })
    if (source[cursor - 2] !== '/') {
      const depths = activeNames.get(name) ?? []
      depths.push(stack.length)
      activeNames.set(name, depths)
      stack.push(name)
    }
  }
  return ranges
}
