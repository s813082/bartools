<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Clipboard } from 'lucide-vue-next'
import Button from '@/components/ui/Button.vue'
import ToolFeedback from '@/shared/ToolFeedback.vue'
import { copyText, describeError, type ToolError } from '@/shared/feedback'
import { useDraft } from '@/shared/useDraft'
import {
  asciiDecode, asciiEncode, asciiTable, base64Decode, base64Encode, decodeCharsets, defaultBase64Decode, defaultBase64Encode, encodeCharsets,
  unicodeDecode, unicodeEncode, urlDecode, urlEncode,
  type AsciiUnit, type Base64DecodeOptions, type Base64EncodeOptions, type Direction, type Radix, type UnicodeFormat,
} from './codec'

type Tab = 'url' | 'base64' | 'unicode' | 'ascii'
const tabs: { id: Tab; label: string }[] = [
  { id: 'url', label: 'URL' }, { id: 'base64', label: 'Base64' }, { id: 'unicode', label: 'Unicode' }, { id: 'ascii', label: 'ASCII' },
]
interface Settings {
  tab: Tab
  live: boolean
  direction: Record<Tab, Direction>
  urlMode: 'component' | 'full'
  unicodeFormat: UnicodeFormat
  radix: Radix
  asciiUnit: AsciiUnit
  base64Encode: Base64EncodeOptions
  base64Decode: Base64DecodeOptions
}
const defaults: Settings = {
  tab: 'url', live: true,
  direction: { url: 'encode', base64: 'encode', unicode: 'encode', ascii: 'encode' },
  urlMode: 'component', unicodeFormat: 'u', radix: 10, asciiUnit: 'codepoint',
  base64Encode: defaultBase64Encode, base64Decode: defaultBase64Decode,
}

const inputs = { url: useDraft('encode', 'input-url'), base64: useDraft('encode', 'input-base64'), unicode: useDraft('encode', 'input-unicode'), ascii: useDraft('encode', 'input-ascii') }
const { value: savedSettings } = useDraft('encode', 'settings')
let restored: Partial<Settings> = {}
try { restored = JSON.parse(savedSettings.value || '{}') } catch { /* 使用預設值 */ }
const settings = ref<Settings>({
  ...defaults, ...restored,
  direction: { ...defaults.direction, ...restored.direction },
  base64Encode: { ...defaults.base64Encode, ...restored.base64Encode },
  base64Decode: { ...defaults.base64Decode, ...restored.base64Decode },
})
const direction = computed({
  get: () => settings.value.direction[settings.value.tab],
  set: value => { settings.value.direction[settings.value.tab] = value },
})
const input = computed({
  get: () => inputs[settings.value.tab].value.value,
  set: value => { inputs[settings.value.tab].value.value = value },
})
const warning = computed(() => inputs[settings.value.tab].warning.value)
const output = ref('')
const error = ref<ToolError>()
const status = ref('')
const table = asciiTable()
const tableFilter = ref('')
const visibleTable = computed(() => {
  const term = tableFilter.value.trim().toLowerCase()
  return term ? table.filter(row => [row.dec, row.hex, row.bin, row.name, row.char].join(' ').toLowerCase().includes(term)) : table
})

function convert(text: string): string {
  const current = settings.value
  const encode = direction.value === 'encode'
  switch (current.tab) {
    case 'url': return encode ? urlEncode(text, current.urlMode) : urlDecode(text)
    case 'unicode': return encode ? unicodeEncode(text, current.unicodeFormat) : unicodeDecode(text)
    case 'ascii': return encode ? asciiEncode(text, current.radix, current.asciiUnit) : asciiDecode(text, current.radix, current.asciiUnit)
    default: return encode ? base64Encode(text, current.base64Encode) : base64Decode(text, current.base64Decode)
  }
}
function run() {
  error.value = undefined
  status.value = ''
  try { output.value = convert(input.value) }
  catch (cause) {
    output.value = ''
    error.value = describeError(cause instanceof Error ? cause.message : '無法轉換。', cause)
  }
}
async function copy() {
  try { await copyText(output.value); status.value = '已複製' }
  catch (cause) { error.value = describeError('無法複製，請手動選取輸出。', cause) }
}
function setWrap(key: 'perLine' | 'wrap76', checked: boolean) {
  settings.value.base64Encode[key] = checked
  if (checked) settings.value.base64Encode[key === 'perLine' ? 'wrap76' : 'perLine'] = false
}
watch(settings, current => { savedSettings.value = JSON.stringify(current) }, { deep: true })
watch(() => settings.value.tab, () => { output.value = ''; error.value = undefined; status.value = ''; if (settings.value.live) run() })
watch([input, settings], () => { if (settings.value.live) run() }, { deep: true, immediate: true })
</script>

<template>
  <section class="tool-body">
    <div class="segmented" role="group" aria-label="編碼格式">
      <Button v-for="item in tabs" :key="item.id" :aria-pressed="settings.tab === item.id" @click="settings.tab = item.id">{{ item.label }}</Button>
    </div>
    <div class="toolbar">
      <div class="segmented" role="group" aria-label="轉換方向">
        <Button :aria-pressed="direction === 'encode'" @click="direction = 'encode'">編碼</Button>
        <Button :aria-pressed="direction === 'decode'" @click="direction = 'decode'">解碼</Button>
      </div>
      <label v-if="settings.tab === 'url' && direction === 'encode'">範圍<select v-model="settings.urlMode"><option value="component">編碼整段（encodeURIComponent）</option><option value="full">編碼整個網址（encodeURI）</option></select></label>
      <label v-if="settings.tab === 'unicode' && direction === 'encode'">格式<select v-model="settings.unicodeFormat"><option value="u">中</option><option value="html-hex">&amp;#x4e2d;</option><option value="html-dec">&amp;#20013;</option></select></label>
      <template v-if="settings.tab === 'ascii'">
        <label>進位<select v-model.number="settings.radix"><option :value="10">十進位</option><option :value="16">十六進位</option><option :value="2">二進位</option></select></label>
        <label>單位<select v-model="settings.asciiUnit"><option value="codepoint">字元碼位</option><option value="utf8">UTF-8 位元組</option></select></label>
      </template>
      <template v-if="settings.tab === 'base64' && direction === 'encode'">
        <label>字元集<select v-model="settings.base64Encode.charset"><option v-for="name in encodeCharsets" :key="name">{{ name }}</option></select></label>
        <label>換行<select v-model="settings.base64Encode.newline"><option value="lf">LF (Unix)</option><option value="crlf">CRLF (Windows)</option></select></label>
        <label class="check"><input type="checkbox" :checked="settings.base64Encode.perLine" @change="setWrap('perLine', ($event.target as HTMLInputElement).checked)" />逐行分別編碼</label>
        <label class="check"><input type="checkbox" :checked="settings.base64Encode.wrap76" @change="setWrap('wrap76', ($event.target as HTMLInputElement).checked)" />每 76 字元換行</label>
        <label class="check"><input v-model="settings.base64Encode.urlSafe" type="checkbox" />URL-safe（Base64URL）</label>
      </template>
      <template v-if="settings.tab === 'base64' && direction === 'decode'">
        <label>字元集<select v-model="settings.base64Decode.charset"><option v-for="name in decodeCharsets" :key="name">{{ name }}</option></select></label>
        <label class="check"><input v-model="settings.base64Decode.perLine" type="checkbox" />逐行分別解碼</label>
      </template>
      <label class="check"><input v-model="settings.live" type="checkbox" />即時轉換</label>
      <Button variant="default" @click="run">轉換</Button>
    </div>
    <ToolFeedback :error="error" :warning="warning" :status="status" />
    <div class="pane-grid">
      <section class="pane"><h2 class="pane-head">輸入</h2><textarea v-model="input" class="io-box" aria-label="輸入" spellcheck="false" /></section>
      <section class="pane">
        <h2 class="pane-head">輸出<Button :disabled="!output" @click="copy"><Clipboard :size="15" />{{ status || '複製' }}</Button></h2>
        <textarea :value="output" class="io-box" aria-label="輸出" readonly spellcheck="false" />
      </section>
    </div>
    <details v-if="settings.tab === 'ascii'" class="pane ascii-table">
      <summary class="pane-head">ASCII 對照表（0–127）</summary>
      <div class="pane-body">
        <input v-model="tableFilter" type="search" aria-label="搜尋 ASCII 對照表" placeholder="輸入字元、十進位、十六進位或名稱（如 LF）" />
        <div class="table-scroll">
          <table>
            <thead><tr><th>十進位</th><th>十六進位</th><th>二進位</th><th>名稱</th><th>字元</th></tr></thead>
            <tbody><tr v-for="row in visibleTable" :key="row.dec"><td>{{ row.dec }}</td><td>{{ row.hex }}</td><td>{{ row.bin }}</td><td>{{ row.name }}</td><td>{{ row.char }}</td></tr></tbody>
          </table>
        </div>
      </div>
    </details>
  </section>
</template>
