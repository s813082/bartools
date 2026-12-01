export const GIF_SIZE_LIMIT = 128_000
export const GIF_FRAME_LIMIT = 50
export const CANVAS_SIZE = 128

export interface Frame { rgba: Uint8Array<ArrayBuffer>; delay: number; group: number }
export interface FitAttempt { colors: number; stride: number; size: number }
export type FitUpdate = FitAttempt & { frames: number; bytes?: number }
export const fitAttempts: FitAttempt[] = [
  ...[256, 128, 64, 32].map(colors => ({ colors, stride: 1, size: 128 })),
  ...[2, 3, 4, 6].map(stride => ({ colors: 32, stride, size: 128 })),
  ...[112, 96, 80, 64].map(size => ({ colors: 32, stride: 6, size })),
]

function equalPixels(first: Uint8Array, second: Uint8Array) {
  const a = new Uint32Array(first.buffer, first.byteOffset, first.length / 4)
  const b = new Uint32Array(second.buffer, second.byteOffset, second.length / 4)
  for (let index = 0; index < a.length; index++) if (a[index] !== b[index]) return false
  return true
}

export function mergeFrames(frames: Frame[]) {
  const result: Frame[] = []
  for (const frame of frames) {
    const last = result.at(-1)
    if (last && equalPixels(last.rgba, frame.rgba)) last.delay += frame.delay
    else result.push({ ...frame })
  }
  return result
}

export function reduceFrames(frames: Frame[], stride: number) {
  const groups = new Map<number, Frame[]>()
  for (const frame of frames) {
    const group = groups.get(frame.group)
    if (group) group.push(frame)
    else groups.set(frame.group, [frame])
  }
  const anchors = new Set([...groups.values()].map(group => group[0]))
  const sampled = new Set([...groups.values()].flatMap(group => group.filter((_, index) => index % stride === 0)))
  const active = frames.filter(frame => sampled.has(frame))
  if (stride > 1 && active.length > GIF_FRAME_LIMIT && anchors.size < GIF_FRAME_LIMIT) {
    const extras = active.filter(frame => !anchors.has(frame))
    const budget = GIF_FRAME_LIMIT - anchors.size
    sampled.clear()
    for (const anchor of anchors) sampled.add(anchor)
    for (let index = 0; index < budget; index++) sampled.add(extras[Math.floor(index * extras.length / budget)])
  }
  if (stride > 1 && anchors.size === GIF_FRAME_LIMIT) {
    sampled.clear()
    for (const anchor of anchors) sampled.add(anchor)
  }
  const result: Frame[] = []
  for (const frame of frames) {
    if (sampled.has(frame)) result.push({ ...frame })
    else {
      const kept = result.at(-1)
      if (kept) kept.delay += frame.delay
    }
  }
  return result
}

export function fitGif(
  input: Frame[],
  encode: (frames: Frame[], attempt: FitAttempt) => Uint8Array<ArrayBuffer>,
  report: (update: FitUpdate) => void = () => {},
) {
  const original = mergeFrames(input)
  for (const attempt of fitAttempts) {
    const frames = attempt.stride === 1 ? original : reduceFrames(original, attempt.stride)
    if (frames.length > GIF_FRAME_LIMIT) {
      report({ ...attempt, frames: frames.length })
      continue
    }
    const bytes = encode(frames, attempt)
    const result = { ...attempt, frames: frames.length, bytes: bytes.length }
    report(result)
    if (bytes.length < GIF_SIZE_LIMIT) return { data: bytes, result }
  }
  throw new Error('無法壓縮到 Slack 大小限制，請縮短片段或減少特效。')
}
