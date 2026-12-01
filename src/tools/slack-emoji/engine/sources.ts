import { CANVAS_SIZE } from './size-fit'
import { normalizeNumber, type Fit } from './settings'
import type { Segment } from './timeline'

function bitmapCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}
export function drawImage(ctx: CanvasRenderingContext2D, image: CanvasImageSource, width: number, height: number, size: number, fit: Fit) {
  const factor = fit === 'cover' ? Math.max(size / width, size / height) : Math.min(size / width, size / height)
  ctx.save()
  ctx.beginPath()
  ctx.rect(-size / 2, -size / 2, size, size)
  ctx.clip()
  ctx.drawImage(image, -width * factor / 2, -height * factor / 2, width * factor, height * factor)
  ctx.restore()
}
function square(source: CanvasImageSource, width: number, height: number, fit: Fit) {
  const canvas = bitmapCanvas(CANVAS_SIZE, CANVAS_SIZE)
  const ctx = canvas.getContext('2d')!
  ctx.translate(CANVAS_SIZE / 2, CANVAS_SIZE / 2)
  drawImage(ctx, source, width, height, CANVAS_SIZE, fit)
  return canvas
}

export async function loadImage(file: File, fit: Fit) {
  try {
    const image = await createImageBitmap(file)
    try { return square(image, image.width, image.height, fit) }
    finally { image.close() }
  } catch (error) {
    throw new Error('無法讀取圖片，請確認檔案格式。', { cause: error })
  }
}

async function gifClip(file: File, start: number, length: number, fit: Fit): Promise<Segment<HTMLCanvasElement>[]> {
  const { parseGIF, decompressFrame } = await import('gifuct-js')
  const parsed = parseGIF(await file.arrayBuffer())
  const { width, height, backgroundColorIndex } = parsed.lsd
  if (!width || !height) throw new Error('GIF 畫布無效。')
  const canvas = bitmapCanvas(width, height)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const patch = bitmapCanvas(1, 1)
  const patchCtx = patch.getContext('2d')!
  const output: Segment<HTMLCanvasElement>[] = []
  let elapsed = 0
  const end = (start + length) * 1000
  for (const frame of parsed.frames) {
    if (!('image' in frame)) continue
    const current = decompressFrame(frame, parsed.gct, true)
    const delay = current.delay || 100
    const next = elapsed + delay
    const { left, top, width: patchWidth, height: patchHeight } = current.dims
    const background = parsed.gct?.[backgroundColorIndex]
    if (elapsed === 0 && background && current.transparentIndex === undefined) {
      ctx.fillStyle = 'rgb(' + background.join(',') + ')'
      ctx.fillRect(0, 0, width, height)
    }
    const snapshot = current.disposalType === 3 ? ctx.getImageData(left, top, patchWidth, patchHeight) : undefined
    patch.width = patchWidth
    patch.height = patchHeight
    const rgba = new Uint8ClampedArray(current.patch)
    patchCtx.putImageData(new ImageData(rgba, patchWidth, patchHeight), 0, 0)
    ctx.drawImage(patch, left, top)
    if (next > start * 1000 && elapsed < end) {
      output.push({
        value: square(canvas, width, height, fit), group: 0,
        duration: Math.min(end, next) - Math.max(start * 1000, elapsed),
      })
    }
    if (next >= end) break
    if (snapshot) ctx.putImageData(snapshot, left, top)
    else if (current.disposalType === 2) {
      ctx.clearRect(left, top, patchWidth, patchHeight)
      if (background && current.transparentIndex === undefined) {
        ctx.fillStyle = 'rgb(' + background.join(',') + ')'
        ctx.fillRect(left, top, patchWidth, patchHeight)
      }
    }
    elapsed = next
  }
  return output
}

function untilVideo(video: HTMLVideoElement, event: 'loadeddata' | 'seeked', start: () => void, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    function cleanup() {
      clearTimeout(timer)
      video.removeEventListener(event, succeed)
      video.removeEventListener('error', fail)
      signal.removeEventListener('abort', cancel)
    }
    function succeed() { cleanup(); resolve() }
    function fail() { cleanup(); reject(new Error('無法解碼影片或擷取畫面，請確認格式及裁切時間。')) }
    function cancel() { cleanup(); reject(new DOMException('取消擷取', 'AbortError')) }
    const timer = setTimeout(fail, 6000)
    video.addEventListener(event, succeed, { once: true })
    video.addEventListener('error', fail, { once: true })
    signal.addEventListener('abort', cancel, { once: true })
    if (signal.aborted) { cancel(); return }
    try { start() } catch (error) { cleanup(); reject(error) }
  })
}
async function videoClip(file: File, start: number, length: number, fit: Fit, signal: AbortSignal): Promise<Segment<HTMLCanvasElement>[]> {
  const url = URL.createObjectURL(file)
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  try {
    await untilVideo(video, 'loadeddata', () => { video.src = url }, signal)
    const end = Math.min(video.duration, start + length)
    if (!Number.isFinite(end) || end <= start) throw new Error('裁切起點超過影片長度。')
    const result: Segment<HTMLCanvasElement>[] = []
    for (let at = start; at < end - 0.001; at += 0.1) {
      if (Math.abs(video.currentTime - at) > 0.001) {
        await untilVideo(video, 'seeked', () => { video.currentTime = at }, signal)
      }
      result.push({ value: square(video, video.videoWidth, video.videoHeight, fit), duration: Math.round(Math.min(0.1, end - at) * 1000), group: 0 })
    }
    return result
  } finally {
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(url)
  }
}

export async function loadClip(file: File, requestedStart: number, requestedLength: number, fit: Fit, signal: AbortSignal) {
  const start = normalizeNumber(requestedStart, 0, Number.MAX_SAFE_INTEGER, 0)
  const length = normalizeNumber(requestedLength, 0.1, 5, 3)
  const header = new Uint8Array(await file.slice(0, 6).arrayBuffer())
  signal.throwIfAborted()
  const gif = String.fromCharCode(...header).startsWith('GIF8')
  const frames = gif ? await gifClip(file, start, length, fit) : await videoClip(file, start, length, fit, signal)
  if (!frames.length) throw new Error('裁切範圍沒有可用的影格。')
  return frames
}
