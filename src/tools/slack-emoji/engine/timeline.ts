const segmenter = new Intl.Segmenter('zh-Hant', { granularity: 'grapheme' })

export function graphemes(text: string) {
  return Array.from(segmenter.segment(text), item => item.segment)
}

export type Split = 'character' | 'line' | 'space'
export interface Segment<T> { value: T; duration: number; group: number }

export function carousel(text: string, split: Split, duration = 400, finalExtra = 200): Segment<string>[] {
  const parts = (split === 'line' ? text.split(/\r?\n/) : split === 'space' ? text.trim().split(/\s+/) : graphemes(text))
    .filter(part => part.trim().length)
  const timings = quantizeDurations(parts.map((_, index) => duration + (index === parts.length - 1 ? finalExtra : 0)))
  return parts.map((value, index) => ({ value, duration: timings[index], group: index }))
}

export function quantizeDurations(durations: number[]) {
  let sourceTime = 0
  let encodedTime = 0
  return durations.map(duration => {
    sourceTime += Math.max(10, duration)
    const nextTime = Math.max(encodedTime + 10, Math.round(sourceTime / 10) * 10)
    const quantized = nextTime - encodedTime
    encodedTime = nextTime
    return quantized
  })
}

export function sampleTimeline<T>(segments: Segment<T>[], animated: boolean) {
  let time = 0
  const total = segments.reduce((sum, segment) => sum + segment.duration, 0)
  const interval = Math.max(50, Math.ceil(total / 1400) * 10)
  const frames: { value: T; group: number; delay: number; time: number; progress: number }[] = []
  for (const segment of segments) {
    const count = animated ? Math.max(1, Math.floor(segment.duration / interval)) : 1
    const timings = quantizeDurations(Array<number>(count).fill(segment.duration / count))
    let elapsed = 0
    for (const delay of timings) {
      frames.push({ value: segment.value, group: segment.group, delay, time: time + elapsed, progress: elapsed / segment.duration })
      elapsed += delay
    }
    time += elapsed
  }
  return frames
}
