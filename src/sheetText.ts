export const graphemes = new Intl.Segmenter('ru', { granularity: 'grapheme' })

export function lines(g: CanvasRenderingContext2D, value: string, width: number) {
  const out: string[] = []
  for (const paragraph of value.trim().split(/\n+/)) {
    let line = ''
    for (const word of paragraph.trim().split(/\s+/)) {
      const next = line ? line + ' ' + word : word
      if (g.measureText(next).width <= width) {
        line = next
        continue
      }
      if (line) out.push(line)
      if (g.measureText(word).width <= width) {
        line = word
        continue
      }
      line = ''
      for (const { segment } of graphemes.segment(word)) {
        if (line && g.measureText(line + segment).width > width) {
          out.push(line)
          line = ''
        }
        line += segment
      }
    }
    if (line) out.push(line)
  }
  return out
}
