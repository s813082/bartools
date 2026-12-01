<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { Download, Film, Image, Images, Type } from 'lucide-vue-next'
import Button from '@/components/ui/Button.vue'
import ToolFeedback from '@/shared/ToolFeedback.vue'
import { useDraft } from '@/shared/useDraft'
import { FILE_LIMIT } from '@/shared/storage'
import { describeError, type ToolError } from '@/shared/feedback'
import ColorField from './ColorField.vue'
import { defaults, effects, fonts, normalizeNumber, type Mode, type Settings } from './engine/settings'
import { loadFont } from './engine/fonts'
import { loadClip, loadImage } from './engine/sources'
import { carousel, sampleTimeline, type Segment } from './engine/timeline'
import { renderFrame, type Source } from './engine/render'
import { CANVAS_SIZE, GIF_FRAME_LIMIT, GIF_SIZE_LIMIT, type FitUpdate, type Frame } from './engine/size-fit'

const modes = [
  { id: 'text', label: '文字', icon: Type }, { id: 'image', label: '單張圖片', icon: Image },
  { id: 'clip', label: 'GIF／影片', icon: Film }, { id: 'sequence', label: '多張圖片', icon: Images },
] as const
const phrases = ['OK', 'NG', '辛苦了', '謝謝', '確認中', '處理中', '完成', '謝主隆恩']
const swatches = ['#171718','#ffffff','#e63737','#f16228','#f4b63b','#e9db39','#68bb4f','#166534','#1c8295','#2854b8','#8a50ae','#eb7fab']
const { value: text, warning: textWarning } = useDraft('slack-emoji', 'text', '謝謝')
const { value: stored, warning: settingsWarning } = useDraft('slack-emoji', 'settings')
let initial = { ...defaults }
try { initial = { ...defaults, ...JSON.parse(stored.value || '{}') } } catch { /* 使用預設值 */ }
const settings = ref<Settings>(initial)
const media = shallowRef<Partial<Record<Mode, File[]>>>({})
const files = computed(() => media.value[settings.value.mode] ?? [])
const weights = computed<readonly number[]>(() => fonts.find(item => item.name === settings.value.font)?.weights ?? fonts[0].weights)
const file = ref<HTMLInputElement>()
const previewDark = ref(false)
const busy = ref(false)
const progress = ref<FitUpdate>()
const result = ref<FitUpdate>()
const url = ref('')
const format = ref<'png' | 'gif'>('png')
const bytes = ref(0)
const error = ref<ToolError>()
const fileError = ref<ToolError>()
const fontWarning = ref(false)
const phase = ref('')
let job = 0
let timer: ReturnType<typeof setTimeout> | undefined
let worker: Worker | undefined
let controller: AbortController | undefined
let decodeCache: { files: File[]; key: string; source: Segment<Source>[] } | undefined

const animated = computed(() => settings.value.effects.length > 0 || settings.value.mode === 'clip' || settings.value.mode === 'sequence'
  || (settings.value.mode === 'text' && settings.value.carousel))
const compressed = computed(() => result.value && (result.value.colors < 256 || result.value.stride > 1 || result.value.size < 128))
watch(settings, value => { stored.value = JSON.stringify(value) }, { deep: true, flush: 'sync' })
watch(() => settings.value.font, () => {
  if (!weights.value.includes(settings.value.weight)) settings.value.weight = weights.value[0]
})
watch([text, settings, media], schedule, { deep: true })

function invalidate() {
  job++
  clearTimeout(timer)
  worker?.terminate()
  worker = undefined
  controller?.abort()
  controller = undefined
}
function resetResult() {
  if (url.value) URL.revokeObjectURL(url.value)
  url.value = ''
  bytes.value = 0
  result.value = undefined
}
function schedule() {
  invalidate()
  error.value = undefined
  progress.value = undefined
  if (settings.value.mode === 'text' ? !text.value.trim() : !files.value.length) {
    busy.value = false
    resetResult()
    return
  }
  phase.value = '正在更新預覽…'
  busy.value = true
  timer = setTimeout(() => { void generate() }, 180)
}
onMounted(schedule)
onUnmounted(() => { invalidate(); resetResult() })

function setMode(mode: Mode) { settings.value.mode = mode; fileError.value = undefined }
function handleFiles(selected: FileList | undefined) {
  if (!selected?.length) return
  const mode = settings.value.mode
  const next = Array.from(selected).slice(0, mode === 'sequence' ? selected.length : 1)
  fileError.value = undefined
  if (next.some(item => item.size > FILE_LIMIT)) {
    fileError.value = { summary: '個別檔案不得超過 20 MB。' }
    return
  }
  if (mode === 'sequence' && next.length > GIF_FRAME_LIMIT) {
    fileError.value = { summary: '多張圖片最多可合成 50 格。請減少圖片數量。' }
    return
  }
  media.value = { ...media.value, [mode]: next }
}
function preset(name: 'green' | 'gold' | 'ice') {
  const pairs = { green: ['#ef4444', '#22c55e'], gold: ['#5b2913', '#ffd37b'], ice: ['#ebf9ff', '#1d4268'] }
  const [foreground, background] = pairs[name]
  Object.assign(settings.value, { foreground, background, transparent: false })
}

async function sources(config: Settings, input: string, items: File[], signal: AbortSignal): Promise<Segment<Source>[]> {
  const duration = normalizeNumber(config.duration, 10, 10_000, 400)
  const extra = normalizeNumber(config.finalExtra, 0, 10_000, 200)
  if (config.mode === 'text') {
    if (!config.carousel) return [{ value: input, duration: 1800, group: 0 }]
    const segments = carousel(input, config.split, duration, extra)
    if (segments.length > GIF_FRAME_LIMIT) throw new Error('輪播超過 50 格，請縮短文字或改用換行分格。')
    return segments
  }
  const key = JSON.stringify([config.mode, config.fit, config.start, config.clipLength])
  let originals = decodeCache?.files === items && decodeCache.key === key ? decodeCache.source : undefined
  if (!originals) {
    originals = config.mode === 'clip'
      ? await loadClip(items[0], config.start, config.clipLength, config.fit, signal)
      : await Promise.all(items.map(async (item, group) => ({ value: await loadImage(item, config.fit), duration: 1800, group })))
    signal.throwIfAborted()
    decodeCache = { key, files: items, source: originals }
  }
  return config.mode === 'sequence' ? originals.map(item => ({ ...item, duration })) : originals
}
function finish(blob: Blob, kind: 'png' | 'gif', summary?: FitUpdate) {
  resetResult()
  url.value = URL.createObjectURL(blob)
  format.value = kind
  bytes.value = blob.size
  result.value = summary
  busy.value = false
}
async function generate() {
  const id = job
  const abort = new AbortController()
  controller = abort
  const config = { ...settings.value, effects: [...settings.value.effects] }
  const input = text.value
  const items = files.value
  const asGif = animated.value
  fontWarning.value = false
  const fail = (cause: unknown) => {
    if (id !== job) return
    resetResult()
    busy.value = false
    error.value = describeError(cause instanceof Error ? cause.message : '無法產生表情。請確認素材，或縮短片段、減少特效。', cause)
  }
  try {
    if (config.mode === 'text' && config.font) {
      phase.value = '正在載入字型…'
      try { await loadFont(config.font, config.weight, input) }
      catch {
        if (id !== job) return
        config.font = ''
        fontWarning.value = true
      }
    }
    if (id !== job) return
    phase.value = '正在處理素材…'
    const segments = await sources(config, input, items, abort.signal)
    if (id !== job) return
    if (!segments.length) { resetResult(); busy.value = false; return }
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = CANVAS_SIZE
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw new Error('此瀏覽器無法繪製 Canvas。')
    if (!asGif) {
      renderFrame(ctx, segments[0].value, config, 0, 0)
      canvas.toBlob(blob => {
        if (id !== job) return
        if (blob) finish(blob, 'png')
        else fail(new Error('無法產生 PNG。'))
      }, 'image/png')
      return
    }
    const frames: Frame[] = sampleTimeline(segments, config.effects.length > 0).map(frame => {
      renderFrame(ctx, frame.value, config, frame.time, frame.progress)
      return { rgba: new Uint8Array(ctx.getImageData(0, 0, CANVAS_SIZE, CANVAS_SIZE).data.buffer), delay: frame.delay, group: frame.group }
    })
    phase.value = '正在編碼 GIF…'
    const process = new Worker(new URL('./encode.worker.ts', import.meta.url), { type: 'module' })
    worker = process
    process.onmessage = ({ data }) => {
      if (id !== job) return
      if (data.type === 'progress') { progress.value = data.progress; return }
      process.terminate()
      if (worker === process) worker = undefined
      if (data.type === 'done') finish(new Blob([data.data], { type: 'image/gif' }), 'gif', data.result)
      else fail(new Error(data.message))
    }
    process.onerror = () => { process.terminate(); if (worker === process) worker = undefined; fail(new Error('GIF 編碼失敗。請縮短片段或減少特效。')) }
    process.postMessage(frames, frames.map(frame => frame.rgba.buffer))
  } catch (cause) { fail(cause) }
}
function cancel() {
  invalidate()
  busy.value = false
  progress.value = undefined
  resetResult()
}
</script>

<template>
  <section class="tool-body">
    <div class="segmented" role="group" aria-label="素材模式">
      <Button v-for="mode in modes" :key="mode.id" :aria-pressed="settings.mode === mode.id" @click="setMode(mode.id)">
        <component :is="mode.icon" :size="16" />{{ mode.label }}
      </Button>
    </div>
    <ToolFeedback :error="fileError || error" :warning="textWarning || settingsWarning" />
    <div class="emoji-layout">
      <div class="emoji-controls">
        <section class="pane">
          <h2 class="pane-head">{{ settings.mode === 'text' ? '文字與樣式' : '素材與裁切' }}</h2>
          <div class="emoji-form">
            <template v-if="settings.mode === 'text'">
              <label>文字<textarea v-model="text" rows="3" placeholder="輸入文字，可換行" /></label>
              <div class="toolbar" role="group" aria-label="常用詞">
                <Button v-for="phrase in phrases" :key="phrase" @click="text = phrase">{{ phrase }}</Button>
              </div>
              <fieldset>
                <legend>字型與排版</legend>
                <div class="emoji-fields">
                  <label>字型<select v-model="settings.font" aria-label="字型"><option v-for="item in fonts" :key="item.name" :value="item.name">{{ item.label }}</option></select></label>
                  <label>字重<select v-model.number="settings.weight"><option v-for="weight in weights" :key="weight" :value="weight">{{ weight === 400 ? '一般 400' : weight === 700 ? '粗體 700' : weight }}</option></select></label>
                  <label>排版<select v-model="settings.layout"><option value="per-line">逐行最大</option><option value="unified">全行統一</option></select></label>
                  <label>方向<select v-model="settings.vertical" aria-label="方向"><option :value="false">橫書</option><option :value="true">直書</option></select></label>
                  <label>水平對齊<select v-model="settings.horizontal"><option value="left">靠左</option><option value="center">置中</option><option value="right">靠右</option></select></label>
                  <label>垂直對齊<select v-model="settings.verticalAlign"><option value="top">靠上</option><option value="middle">置中</option><option value="bottom">靠下</option></select></label>
                </div>
                <div v-if="fontWarning" class="toolbar"><p class="notice">字型載入失敗，目前使用系統字型。</p><Button @click="schedule">重試字型</Button></div>
              </fieldset>
              <fieldset>
                <legend>配色</legend>
                <div class="toolbar"><Button @click="preset('green')">綠底紅字</Button><Button @click="preset('gold')">蜜金</Button><Button @click="preset('ice')">冰藍</Button></div>
                <div class="swatches" role="group" aria-label="文字色票">
                  <button v-for="swatch in swatches" :key="swatch" type="button" class="swatch" :style="{ '--swatch': swatch }" :aria-label="'文字顏色 ' + swatch" :aria-pressed="settings.foreground === swatch" @click="settings.foreground = swatch"></button>
                </div>
                <div class="emoji-fields">
                  <ColorField v-model="settings.foreground" label="文字顏色" />
                  <label class="check"><input v-model="settings.transparent" type="checkbox" />透明背景</label>
                  <ColorField v-if="!settings.transparent" v-model="settings.background" label="背景色" />
                  <label class="check"><input v-model="settings.outline" type="checkbox" />描邊</label>
                  <ColorField v-if="settings.outline" v-model="settings.outlineColor" label="描邊色" />
                  <label class="check"><input v-model="settings.gradient" type="checkbox" />漸層</label>
                  <ColorField v-if="settings.gradient" v-model="settings.gradientColor" label="漸層終點色" />
                  <label>陰影效果<select v-model="settings.shadow"><option value="none">無</option><option value="shadow">陰影</option><option value="glow">發光</option></select></label>
                </div>
              </fieldset>
            </template>
            <template v-else>
              <label>{{ settings.mode === 'clip' ? '選擇 GIF 或影片' : '選擇圖片' }}
                <input :key="settings.mode" ref="file" type="file" :multiple="settings.mode === 'sequence'" :accept="settings.mode === 'clip' ? 'image/gif,video/*,.gif' : 'image/*'" @change="handleFiles(file?.files ?? undefined); if (file) file.value = ''" />
              </label>
              <ul v-if="files.length" class="notice"><li v-for="(item, index) in files" :key="index">{{ item.name }}</li></ul>
              <p v-else class="notice">每個檔案最多 20 MB。</p>
              <label>裁切方式<select v-model="settings.fit"><option value="contain">完整顯示，周圍留白</option><option value="cover">填滿畫布，裁切邊緣</option></select></label>
              <div v-if="settings.mode === 'clip'" class="emoji-fields">
                <label>起點（秒）<input v-model.number="settings.start" type="number" min="0" step="0.1" /></label>
                <label>片段長度（秒）<input v-model.number="settings.clipLength" type="number" min="0.1" max="5" step="0.1" @change="settings.clipLength = normalizeNumber(settings.clipLength, 0.1, 5, 3)" /></label>
              </div>
            </template>
          </div>
        </section>
        <section class="pane">
          <h2 class="pane-head">輪播與特效</h2>
          <div class="emoji-form">
            <label v-if="settings.mode === 'text'" class="check"><input v-model="settings.carousel" type="checkbox" />文字輪播</label>
            <div v-if="(settings.mode === 'text' && settings.carousel) || settings.mode === 'sequence'" class="emoji-fields">
              <label v-if="settings.mode === 'text'">分格方式<select v-model="settings.split"><option value="character">一格一字</option><option value="line">以換行分格</option><option value="space">以空白分格</option></select></label>
              <label>每格停留（毫秒）<input v-model.number="settings.duration" type="number" min="10" max="10000" step="10" /></label>
              <label v-if="settings.mode === 'text'">末格額外停留（毫秒）<input v-model.number="settings.finalExtra" type="number" min="0" max="10000" step="10" /></label>
            </div>
            <fieldset>
              <legend>疊加特效</legend>
              <div class="toolbar">
                <label v-for="effect in effects" :key="effect.id" class="check"><input v-model="settings.effects" type="checkbox" :value="effect.id" />{{ effect.label }}</label>
              </div>
            </fieldset>
          </div>
        </section>
      </div>
      <aside class="pane emoji-preview">
        <header class="pane-head"><h2>即時預覽</h2><span>128 × 128 px</span></header>
        <div class="emoji-preview-body">
          <div class="emoji-stage"><img v-if="url" :src="url" alt="表情預覽" width="128" height="128" /><p v-else class="notice">{{ busy ? phase : '輸入文字或選擇素材' }}</p></div>
          <div class="segmented" role="group" aria-label="Slack 背景">
            <Button :aria-pressed="!previewDark" @click="previewDark = false">Slack 淺色</Button>
            <Button :aria-pressed="previewDark" @click="previewDark = true">Slack 深色</Button>
          </div>
          <div class="slack-stage" :data-dark="previewDark">
            <span><img v-if="url" :src="url" alt="22 px 表情預覽" width="22" height="22" />22 px</span>
            <span><img v-if="url" :src="url" alt="44 px 表情預覽" width="44" height="44" />44 px</span>
          </div>
          <div class="size-plate" aria-live="polite">
            <p class="size-figure" data-testid="file-size"><b>{{ (bytes / 1000).toFixed(2) }}</b> KB / 128 KB <template v-if="result">｜{{ result.frames }} 格</template></p>
            <progress class="emoji-progress" :value="bytes" :max="GIF_SIZE_LIMIT" aria-label="Slack 檔案大小上限"></progress>
            <p v-if="busy" class="notice">{{ phase }} <template v-if="progress">{{ progress.colors }} 色／{{ progress.frames }} 格</template></p>
            <p v-if="compressed && result" class="notice" data-testid="fit-summary">已壓縮至 {{ result.colors }} 色、{{ result.frames }} 格，內容 {{ result.size }} px。</p>
          </div>
          <Button v-if="url && !busy" as="a" variant="default" :href="url" :download="'bartools-emoji.' + format"><Download :size="16" />下載 {{ format.toUpperCase() }}</Button>
          <Button v-else-if="busy" @click="cancel">取消產生</Button>
        </div>
      </aside>
    </div>
  </section>
</template>
