import { effectState } from './effects'
import { CANVAS_SIZE } from './size-fit'
import { drawText } from './text-layout'
import type { Settings } from './settings'

export type Source = string | HTMLCanvasElement
const hex = /^#[0-9a-f]{6}$/i
function color(value: string, fallback: string) { return hex.test(value) ? value : fallback }

export function renderFrame(ctx: CanvasRenderingContext2D, source: Source, settings: Settings, time: number, progress: number) {
  const size = CANVAS_SIZE
  const effect = effectState(settings.effects, time, progress, size)
  ctx.clearRect(0, 0, size, size)
  if (typeof source === 'string' && !settings.transparent) {
    ctx.fillStyle = color(settings.background, '#fbf4df')
    ctx.fillRect(0, 0, size, size)
  }
  ctx.save()
  ctx.translate(size / 2 + effect.x, size / 2 + effect.y)
  ctx.rotate(effect.rotation)
  ctx.scale(effect.scale, effect.scale)
  ctx.globalAlpha = effect.opacity
  if (typeof source !== 'string') {
    if (effect.hue !== undefined) ctx.filter = 'hue-rotate(' + effect.hue + 'deg) saturate(1.3)'
    if (effect.reveal < 1) {
      ctx.beginPath()
      ctx.rect(-size / 2, -size / 2, size * effect.reveal, size)
      ctx.clip()
    }
    ctx.drawImage(source, -size / 2, -size / 2)
  } else {
    const front = effect.hue === undefined ? color(settings.foreground, '#2a654e') : 'hsl(' + effect.hue + ' 90% 51%)'
    if (settings.gradient) {
      const gradient = ctx.createLinearGradient(-size / 2, -size / 2, size / 2, size / 2)
      gradient.addColorStop(0, front)
      gradient.addColorStop(1, color(settings.gradientColor, '#ee7956'))
      ctx.fillStyle = gradient
    } else ctx.fillStyle = front
    if (settings.shadow !== 'none') {
      ctx.shadowColor = settings.shadow === 'glow' ? front : '#151515b8'
      ctx.shadowBlur = settings.shadow === 'glow' ? 8 : 3
      if (settings.shadow === 'shadow') { ctx.shadowOffsetX = 2; ctx.shadowOffsetY = 3 }
    }
    drawText(ctx, source, { ...settings, outlineColor: color(settings.outlineColor, '#19141e') }, size - (settings.shadow !== 'none' ? 18 : settings.outline ? 12 : 8), effect.reveal)
  }
  ctx.restore()
}
