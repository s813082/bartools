<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { Compartment, EditorState, Text, Transaction } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { getChunks, MergeView, unifiedMergeView } from '@codemirror/merge'
import type { Chunk } from '@codemirror/merge'
import { ArrowDown, ArrowUp, ArrowLeftRight, Upload } from 'lucide-vue-next'
import Button from '@/components/ui/Button.vue'
import CodeEditor from '@/shared/editor/CodeEditor.vue'
import ToolFeedback from '@/shared/ToolFeedback.vue'
import { editorSetup, editorTheme } from '@/shared/editor/setup'
import { useDraft } from '@/shared/useDraft'
import { readTextFile } from '@/shared/storage'
import { describeError, type ToolError } from '@/shared/feedback'
import { normalizeText } from './compare'

const { value: left, warning: leftWarning } = useDraft('text-diff', 'left')
const { value: right, warning: rightWarning } = useDraft('text-diff', 'right')
const layout = ref<'split' | 'unified'>('split')
const ignoreSpace = ref(false)
const ignoreCase = ref(false)
const collapse = ref(false)
const format = ref<'sql' | 'json' | ''>('')
const formatted = ref<[string, string]>()
const copies = computed(() => Boolean(format.value || ignoreSpace.value || ignoreCase.value))
const showOriginals = computed(() => layout.value === 'unified' || copies.value)
const activeText = computed(() => (formatted.value ?? [left.value, right.value])
  .map(value => normalizeText(value, ignoreSpace.value, ignoreCase.value)))
const host = ref<HTMLElement>()
const fileLeft = ref<HTMLInputElement>()
const fileRight = ref<HTMLInputElement>()
const error = ref<ToolError>()
const busy = ref(false)
const stats = ref({ added: 0, removed: 0, count: 0 })
const current = ref(-1)
let split: MergeView | undefined
let unified: EditorView | undefined
let observer: MutationObserver | undefined
let themeSlots: { slot: Compartment; view: EditorView }[] = []
let formatJob = 0
const fileJobs = { left: 0, right: 0 }

function chunks(): readonly Chunk[] {
  return split?.chunks ?? (unified ? getChunks(unified.state)?.chunks : undefined) ?? []
}
function lineCount(doc: Text, from: number, to: number) {
  if (from >= to || from > doc.length || !doc.length) return 0
  return doc.lineAt(Math.min(to - 1, doc.length)).number - doc.lineAt(from).number + 1
}
function updateStats() {
  const items = chunks()
  const a = split?.a.state.doc ?? Text.of(activeText.value[0].split('\n'))
  const b = split?.b.state.doc ?? unified?.state.doc ?? Text.of(activeText.value[1].split('\n'))
  stats.value = {
    count: items.length,
    removed: items.reduce((sum, item) => sum + lineCount(a, item.fromA, item.toA), 0),
    added: items.reduce((sum, item) => sum + lineCount(b, item.fromB, item.toB), 0),
  }
  current.value = -1
}
function destroy() {
  split?.destroy()
  unified?.destroy()
  split = undefined
  unified = undefined
  themeSlots = []
  host.value?.replaceChildren()
}
function build() {
  destroy()
  if (!host.value) return
  const [a, b] = activeText.value
  const collapseUnchanged = collapse.value ? { margin: 2, minSize: 3 } : undefined
  function config(doc: string, side: 'left' | 'right', readOnly: boolean, theme: Compartment) {
    return {
      doc,
      extensions: [
        editorSetup, theme.of(editorTheme()), EditorView.lineWrapping,
        EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly),
        EditorView.contentAttributes.of({ 'aria-label': side === 'left' ? '左側比對文本' : '右側比對文本' }),
        EditorView.updateListener.of(update => {
          if (!update.docChanged || readOnly) return
          const field = side === 'left' ? left : right
          const next = update.state.doc.toString()
          if (field.value !== next) field.value = next
        }),
      ],
    }
  }
  if (layout.value === 'split') {
    const first = new Compartment()
    const second = new Compartment()
    split = new MergeView({
      a: config(a, 'left', copies.value, first),
      b: config(b, 'right', copies.value, second),
      parent: host.value, collapseUnchanged, gutter: true, highlightChanges: true,
    })
    themeSlots = [{ slot: first, view: split.a }, { slot: second, view: split.b }]
  } else {
    const theme = new Compartment()
    const state = config(b, 'right', true, theme)
    unified = new EditorView({
      parent: host.value, doc: b, extensions: [
        state.extensions, unifiedMergeView({ original: a, collapseUnchanged, gutter: true, mergeControls: false }),
      ],
    })
    themeSlots = [{ slot: theme, view: unified }]
  }
  updateStats()
}
function syncResult() {
  if (!split || copies.value) { build(); return }
  for (const [view, text] of [[split.a, left.value], [split.b, right.value]] as const) {
    if (view.state.doc.toString() !== text) view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: text },
      annotations: Transaction.addToHistory.of(false),
    })
  }
  updateStats()
}
watch([layout, copies, collapse], build, { flush: 'post' })
watch(activeText, syncResult, { flush: 'post' })
watch([left, right, format], async ([a, b, selection]) => {
  const job = ++formatJob
  formatted.value = undefined
  error.value = undefined
  busy.value = Boolean(selection)
  if (!selection) return
  try {
    const transform = selection === 'json'
      ? (await import('../json-editor/structure')).formatJson
      : (await import('../sql-format/format')).beautifySql
    if (job === formatJob) formatted.value = [a.trim() ? transform(a) : '', b.trim() ? transform(b) : '']
  } catch (cause) {
    if (job === formatJob) error.value = describeError('無法格式化，請檢查左右兩側的語法。目前顯示原始文本的比對。', cause)
  } finally { if (job === formatJob) busy.value = false }
})
onMounted(() => {
  build()
  observer = new MutationObserver(() => {
    for (const { slot, view } of themeSlots) view.dispatch({ effects: slot.reconfigure(editorTheme()) })
  })
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
})
onUnmounted(() => { formatJob++; fileJobs.left++; fileJobs.right++; destroy(); observer?.disconnect() })

function jump(direction: -1 | 1) {
  const changes = chunks()
  if (!changes.length) return
  current.value = current.value < 0 ? (direction === 1 ? 0 : changes.length - 1) : (current.value + direction + changes.length) % changes.length
  const chunk = changes[current.value]
  const view = unified ?? (chunk.fromB === chunk.toB ? split?.a : split?.b)
  if (!view) return
  const position = Math.min(view.state.doc.length, view === split?.a ? chunk.fromA : chunk.fromB)
  view.dispatch({ selection: { anchor: position }, effects: EditorView.scrollIntoView(position, { y: 'center' }) })
  if (split) {
    const other = view === split.a ? split.b : split.a
    if (matchMedia('(max-width: 767px)').matches) view.dom.scrollIntoView({ block: 'nearest' })
    else other.dispatch({ selection: { anchor: Math.min(other.state.doc.length, other === split.a ? chunk.fromA : chunk.fromB) } })
  }
}
function swap() { [left.value, right.value] = [right.value, left.value] }
function clear() { left.value = ''; right.value = ''; format.value = '' }
async function loadFile(side: 'left' | 'right', file?: File) {
  if (!file) return
  const job = ++fileJobs[side]
  error.value = undefined
  try {
    const value = await readTextFile(file)
    if (job === fileJobs[side]) (side === 'left' ? left : right).value = value
  } catch (cause) {
    if (job === fileJobs[side]) error.value = describeError(cause instanceof Error ? cause.message : '無法讀取檔案。', cause)
  }
}
function drop(event: DragEvent, side?: 'left' | 'right') {
  if (!event.dataTransfer?.files.length) return
  event.preventDefault()
  event.stopPropagation()
  const target = event.target as HTMLElement
  void loadFile(side ?? (target.closest('.cm-merge-b') ? 'right' : 'left'), event.dataTransfer.files[0])
}
function allowDrop(event: DragEvent) {
  if (event.dataTransfer?.types.includes('Files')) event.preventDefault()
}
</script>

<template>
  <section class="tool-body">
    <div class="toolbar">
      <div class="segmented" role="group" aria-label="檢視方式">
        <Button :aria-pressed="layout === 'split'" @click="layout = 'split'">並排</Button>
        <Button :aria-pressed="layout === 'unified'" @click="layout = 'unified'">單欄</Button>
      </div>
      <div class="segmented" role="group" aria-label="差異跳轉">
        <Button size="icon" aria-label="上一處差異" title="上一處差異" :disabled="!stats.count" @click="jump(-1)"><ArrowUp :size="15" /></Button>
        <Button size="icon" aria-label="下一處差異" title="下一處差異" :disabled="!stats.count" @click="jump(1)"><ArrowDown :size="15" /></Button>
      </div>
      <output class="plate" aria-label="差異位置"><b>{{ current + 1 }}</b> / {{ stats.count }}</output>
      <Button @click="swap"><ArrowLeftRight :size="15" />交換左右</Button>
      <label><input v-model="ignoreSpace" type="checkbox" />忽略空白</label>
      <label><input v-model="ignoreCase" type="checkbox" />忽略大小寫</label>
      <label><input v-model="collapse" type="checkbox" />只看差異</label>
      <label>格式化後比對<select v-model="format"><option value="">原始文本</option><option value="sql">SQL</option><option value="json">JSON</option></select></label>
      <Button @click="clear">清空</Button>
      <output class="plate toolbar-figures" aria-label="增減行數">新增 <b>{{ stats.added }}</b> 行｜刪除 <b>{{ stats.removed }}</b> 行</output>
    </div>
    <ToolFeedback :error="error" :warning="leftWarning || rightWarning" :status="busy ? '正在格式化副本…' : ''" />
    <input ref="fileLeft" type="file" hidden @change="loadFile('left', fileLeft?.files?.[0]); if (fileLeft) fileLeft.value = ''" />
    <input ref="fileRight" type="file" hidden @change="loadFile('right', fileRight?.files?.[0]); if (fileRight) fileRight.value = ''" />
    <div v-if="showOriginals" class="pane-grid diff-grid">
      <section class="pane" @dragover.capture="allowDrop" @drop.capture="drop($event, 'left')">
        <div class="pane-head"><h2>左側原稿</h2><Button variant="ghost" @click="fileLeft?.click()"><Upload :size="14" />開啟左側檔案</Button></div>
        <CodeEditor v-model="left" label="左側原稿" />
      </section>
      <section class="pane" @dragover.capture="allowDrop" @drop.capture="drop($event, 'right')">
        <div class="pane-head"><h2>右側原稿</h2><Button variant="ghost" @click="fileRight?.click()"><Upload :size="14" />開啟右側檔案</Button></div>
        <CodeEditor v-model="right" label="右側原稿" />
      </section>
    </div>
    <section class="pane diff-view" aria-label="差異檢視">
      <div v-if="!showOriginals" class="pane-head">
        <Button variant="ghost" @click="fileLeft?.click()"><Upload :size="14" />開啟左側檔案</Button>
        <Button variant="ghost" @click="fileRight?.click()"><Upload :size="14" />開啟右側檔案</Button>
      </div>
      <h2 v-else class="pane-head">{{ copies ? '處理後的比對結果' : '單欄差異' }}</h2>
      <div ref="host" @dragover.capture="allowDrop" @drop.capture="drop($event)"></div>
    </section>
  </section>
</template>
