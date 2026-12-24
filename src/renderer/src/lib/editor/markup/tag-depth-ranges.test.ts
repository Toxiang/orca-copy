import { expect, it } from 'vitest'
import { htmlTagDepthRanges } from './html-tag-depth-ranges'
import { xmlTagDepthRanges } from './xml-tag-depth-ranges'

it('keeps source name spans paired at their opening depth across markup recovery', () => {
  const xml =
    '<!DOCTYPE r [<?pi ] > <fake> [ [?><!ENTITY gt "a>b">]><r><!-- 😀 <fake/> --><x:a q=">"><β/></r><next/>'
  expect(
    xmlTagDepthRanges(xml).map(({ start, end, depth }) => [xml.slice(start, end), depth])
  ).toEqual([
    ['r', 0],
    ['x:a', 1],
    ['β', 2],
    ['r', 0],
    ['next', 0]
  ])

  const html =
    '<DIV><ul><li>a<li>b</ul><script>"<fake>"</script><table><tr><td>x<td>y</table></DIV>'
  expect(
    htmlTagDepthRanges(html).map(({ start, end, depth }) => [html.slice(start, end), depth])
  ).toEqual([
    ['DIV', 0],
    ['ul', 1],
    ['li', 2],
    ['li', 2],
    ['ul', 1],
    ['script', 1],
    ['script', 1],
    ['table', 1],
    ['tr', 2],
    ['td', 3],
    ['td', 3],
    ['table', 1],
    ['DIV', 0]
  ])
})
