import { applyPalette, GIFEncoder, quantize } from 'gifenc'
import { CANVAS_SIZE, fitGif, type Frame, type FitAttempt } from './engine/size-fit'

function resize(rgba: Frame['rgba'], size: number): Frame['rgba'] {
  if (size === CANVAS_SIZE) return rgba
  const source = new OffscreenCanvas(CANVAS_SIZE, CANVAS_SIZE)
  const output = new OffscreenCanvas(CANVAS_SIZE, CANVAS_SIZE)
  source.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer), CANVAS_SIZE, CANVAS_SIZE), 0, 0)
  const ctx = output.getContext('2d')!
  const offset = (CANVAS_SIZE - size) / 2
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, offset, offset, size, size)
  return new Uint8Array(ctx.getImageData(0, 0, CANVAS_SIZE, CANVAS_SIZE).data.buffer)
}

function hasTransparentPixels(rgba: Uint8Array) {
  for (let channel = 3; channel < rgba.length; channel += 4) if (rgba[channel] <= 128) return true
  return false
}

function paletteFor(rgba: Uint8Array<ArrayBuffer>, colors: number, transparent: boolean) {
  if (!transparent) return quantize(rgba, colors, { format: 'rgb444' })
  const visible = new Uint8Array(rgba.length)
  let count = 0
  for (let offset = 0; offset < rgba.length; offset += 4) {
    if (rgba[offset + 3] <= 128) continue
    visible.set(rgba.subarray(offset, offset + 4), count)
    count += 4
  }
  return count ? quantize(visible.slice(0, count), colors - 1, { format: 'rgb444' }) : [[0, 0, 0]]
}

function encode(frames: Frame[], attempt: FitAttempt) {
  const gif = GIFEncoder()
  const transparent = attempt.size < CANVAS_SIZE || frames.some(frame => hasTransparentPixels(frame.rgba))
  for (const frame of frames) {
    const rgba = resize(frame.rgba, attempt.size)
    const palette = paletteFor(rgba, attempt.colors, transparent)
    const indexed = applyPalette(rgba, palette, 'rgb444')
    if (transparent) {
      palette.unshift([0, 0, 0])
      for (let pixel = 0; pixel < indexed.length; pixel++) {
        indexed[pixel] = rgba[pixel * 4 + 3] <= 128 ? 0 : indexed[pixel] + 1
      }
    }
    gif.writeFrame(indexed, CANVAS_SIZE, CANVAS_SIZE, {
      palette, delay: frame.delay, repeat: 0, dispose: 2, transparent, transparentIndex: 0,
    })
  }
  gif.finish()
  return gif.bytes()
}

self.onmessage = (event: MessageEvent<Frame[]>) => {
  try {
    const result = fitGif(event.data, encode, progress => self.postMessage({ type: 'progress', progress }))
    self.postMessage({ type: 'done', ...result }, { transfer: [result.data.buffer] })
  } catch (error) {
    self.postMessage({ type: 'error', message: error instanceof Error ? error.message : String(error) })
  }
}
