import type { Split } from './timeline'

export const effects = [
  { id: 'blink', label: '閃爍' }, { id: 'marquee', label: '跑馬燈' },
  { id: 'pulse', label: '縮放脈動' }, { id: 'shake', label: '抖動' },
  { id: 'spin', label: '旋轉' }, { id: 'party', label: 'party 彩虹' },
  { id: 'bounce', label: '彈跳' }, { id: 'swing', label: '搖擺' },
  { id: 'typing', label: '打字機' },
] as const

export type Effect = (typeof effects)[number]['id']
export type Mode = 'text' | 'image' | 'clip' | 'sequence'
export type Fit = 'contain' | 'cover'
export interface Settings {
  mode: Mode
  font: string
  weight: number
  foreground: string
  background: string
  transparent: boolean
  outline: boolean
  outlineColor: string
  gradient: boolean
  gradientColor: string
  shadow: 'none' | 'shadow' | 'glow'
  horizontal: 'left' | 'center' | 'right'
  verticalAlign: 'top' | 'middle' | 'bottom'
  layout: 'per-line' | 'unified'
  vertical: boolean
  carousel: boolean
  split: Split
  duration: number
  finalExtra: number
  effects: Effect[]
  fit: Fit
  start: number
  clipLength: number
}
export const defaults: Settings = {
  mode: 'text', font: '', weight: 700, foreground: '#ef4444', background: '#22c55e', transparent: false,
  outline: false, outlineColor: '#19141e', gradient: false, gradientColor: '#ee7956', shadow: 'none',
  horizontal: 'center', verticalAlign: 'middle', layout: 'per-line', vertical: false,
  carousel: false, split: 'character', duration: 400, finalExtra: 200, effects: [],
  fit: 'contain', start: 0, clipLength: 3,
}

const variable = [300, 400, 500, 600, 700, 800, 900]
export const fonts = [
  { name: '', label: '系統字型', weights: [400, 700] },
  { name: 'Noto Sans TC', label: 'Noto Sans TC', weights: variable },
  { name: 'Noto Serif TC', label: 'Noto Serif TC', weights: variable },
  { name: 'LXGW WenKai TC', label: '霞鶩文楷 TC', weights: [300, 400, 700] },
  { name: 'Iansui', label: '芫荽', weights: [400] },
  { name: 'Huninn', label: '粉圓', weights: [400] },
  { name: 'Chiron Hei HK', label: '昭源黑體', weights: variable },
  { name: 'Chiron Sung HK', label: '昭源宋體', weights: variable },
  { name: 'Cactus Classical Serif', label: '仙人掌明體', weights: [400] },
  { name: 'Noto Sans JP', label: 'Noto Sans JP', weights: variable },
  { name: 'Noto Serif JP', label: 'Noto Serif JP', weights: variable },
  { name: 'Bungee', label: 'Bungee', weights: [400] },
  { name: 'Rubik Mono One', label: 'Rubik Mono One', weights: [400] },
] as const

export const normalizeNumber = (value: number, min: number, max: number, fallback: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback
