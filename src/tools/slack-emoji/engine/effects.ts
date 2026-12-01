import type { Effect } from './settings'

export function effectState(effects: readonly Effect[], time: number, progress: number, size: number) {
  const t = time / 1000
  const wave = Math.PI * 2
  const has = (effect: Effect) => effects.includes(effect)
  return {
    reveal: has('typing') ? Math.min(1, 0.06 + progress * 1.8) : 1,
    opacity: has('blink') && Math.floor(t * 5) % 2 === 1 ? 0.13 : 1,
    x: (has('marquee') ? (0.5 - (t / 1.5) % 1) * size * 2 : 0) + (has('shake') ? Math.sin(t * 83) * 5 : 0),
    y: (has('bounce') ? -Math.abs(Math.sin(wave * t)) * 17 : 0) + (has('shake') ? Math.cos(t * 67) * 4 : 0),
    scale: has('pulse') ? 0.8 + Math.sin(wave * t) * 0.17 : 1,
    rotation: (has('spin') ? wave * t / 1.8 : 0) + (has('swing') ? Math.sin(wave * t * 1.5) * 0.23 : 0),
    hue: has('party') ? Math.round(t * 310) % 360 : undefined,
  }
}
