import { graphemes } from './timeline'
import type { Settings } from './settings'

interface VerticalPart { text: string; rotated: boolean; punctuation: boolean }
const verticalForms: Record<string, string> = {
  '、': '︑', '。': '︒', '，': '︐', '；': '︔', '：': '︓', '！': '︕', '？': '︖',
  '（': '︵', '）': '︶', '「': '﹁', '」': '﹂', '『': '﹃', '』': '﹄',
  '【': '︻', '】': '︼', '…': '︙', '—': '︱', '～': '︴', '《': '︽', '》': '︾',
}

export function verticalParts(text: string): VerticalPart[] {
  const parts: VerticalPart[] = []
  for (const char of graphemes(text)) {
    const rotated = /^[\p{Script=Latin}\p{M}\d.,!?'":;@%&+\-_/]+$/u.test(char)
    const prior = parts.at(-1)
    if (rotated && prior?.rotated) prior.text += char
    else parts.push({ text: char, rotated, punctuation: Object.hasOwn(verticalForms, char) })
  }
  return parts
}

type Context = CanvasRenderingContext2D
const fallback = '"PingFang TC","Microsoft JhengHei","Noto Sans CJK TC",sans-serif'

function font(ctx: Context, settings: Settings, size: number) {
  ctx.font = settings.weight + ' ' + size + 'px ' + (settings.font ? '"' + settings.font + '",' : '') + fallback
}

function maxFitting(fits: (size: number) => boolean, limit: number) {
  let low = 1
  let high = Math.max(1, Math.floor(limit))
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    if (fits(middle)) low = middle
    else high = middle - 1
  }
  return low
}

function position(available: number, box: number, alignment: string) {
  if (alignment === 'left' || alignment === 'top') return -available / 2
  if (alignment === 'right' || alignment === 'bottom') return available / 2 - box
  return -box / 2
}

function ink(ctx: Context, text: string, x: number, y: number, settings: Settings, size: number) {
  if (!text) return
  const metrics = ctx.measureText(text)
  const width = metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight
  const height = metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent
  const start = x + metrics.actualBoundingBoxLeft - width / 2
  const baseline = y + metrics.actualBoundingBoxAscent - height / 2
  if (settings.outline) {
    ctx.lineWidth = Math.max(1.5, size * 0.055)
    ctx.lineJoin = 'round'
    ctx.strokeStyle = settings.outlineColor
    ctx.strokeText(text, start, baseline)
  }
  ctx.fillText(text, start, baseline)
}

export function drawText(ctx: Context, text: string, settings: Settings, available: number, reveal: number) {
  const lines = text.split(/\r?\n/)
  const visibleCount = Math.ceil(graphemes(text).length * reveal)
  let remaining = visibleCount
  if (!settings.vertical) {
    const slot = available / lines.length
    const widths = (line: string, size: number) => {
      font(ctx, settings, size)
      const bounds = ctx.measureText(line)
      return Math.max(bounds.width, bounds.actualBoundingBoxLeft + bounds.actualBoundingBoxRight)
    }
    const sizes = lines.map(line => maxFitting(size => widths(line, size) <= available, slot * 0.94))
    const globalSize = Math.min(...sizes)
    const rowSizes = sizes.map(size => settings.layout === 'unified' ? globalSize : size)
    const heights = rowSizes.map(size => Math.min(slot, size * 1.12))
    let y = position(available, heights.reduce((sum, height) => sum + height, 0), settings.verticalAlign)
    for (const [index, line] of lines.entries()) {
      const size = rowSizes[index]
      font(ctx, settings, size)
      const width = widths(line, size)
      const parts = graphemes(line)
      ink(ctx, parts.slice(0, Math.max(0, remaining)).join(''), position(available, width, settings.horizontal) + width / 2, y + heights[index] / 2, settings, size)
      remaining -= parts.length + 1
      y += heights[index]
    }
    return
  }
  const columns = lines.map(verticalParts)
  const slot = available / columns.length
  function advance(part: VerticalPart, size: number) {
    return part.rotated ? Math.max(size, ctx.measureText(part.text).width * 1.04) : size * 1.03
  }
  const sizes = columns.map(parts => maxFitting(size => {
    font(ctx, settings, size)
    return parts.reduce((sum, part) => sum + advance(part, size), 0) <= available
  }, slot * 0.94))
  const globalSize = Math.min(...sizes)
  const columnSizes = sizes.map(size => settings.layout === 'unified' ? globalSize : size)
  const widths = columnSizes.map(size => Math.min(slot, size * 1.12))
  const totalWidth = widths.reduce((sum, width) => sum + width, 0)
  let edge = position(available, totalWidth, settings.horizontal) + totalWidth
  for (const [index, parts] of columns.entries()) {
    const size = columnSizes[index]
    font(ctx, settings, size)
    const x = edge - widths[index] / 2
    edge -= widths[index]
    const height = parts.reduce((sum, part) => sum + advance(part, size), 0)
    let y = position(available, height, settings.verticalAlign)
    for (const part of parts) {
      const step = advance(part, size)
      const letters = graphemes(part.text)
      const visible = letters.slice(0, Math.max(0, remaining)).join('')
      remaining -= letters.length
      ctx.save()
      ctx.translate(x, y + step / 2)
      if (part.rotated) ctx.rotate(Math.PI / 2)
      const replacement = part.punctuation ? verticalForms[visible] : undefined
      const corner = part.punctuation && /^[、。，]$/.test(visible) ? size * 0.17 : 0
      ink(ctx, replacement ?? visible, corner, -corner, settings, size)
      ctx.restore()
      y += step
    }
    remaining--
  }
}
