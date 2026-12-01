<script setup lang="ts">
import { onUnmounted, ref, watch } from 'vue'
import { html } from '@codemirror/lang-html'
import { Clipboard, Minimize2, Trash2, WandSparkles } from 'lucide-vue-next'
import Button from '@/components/ui/Button.vue'
import CodeEditor from '@/shared/editor/CodeEditor.vue'
import ToolFeedback from '@/shared/ToolFeedback.vue'
import { copyText, describeError, type ToolError } from '@/shared/feedback'
import { useDraft } from '@/shared/useDraft'
import { compactHtml } from './format'

const { value: source, warning } = useDraft('html-format', 'source')
const language = html()
const output = ref('')
const error = ref<ToolError>()
const status = ref('')
const busy = ref(false)
let request = 0
let worker: Worker | undefined

function invalidate() {
  request++
  worker?.terminate()
  worker = undefined
  busy.value = false
}
watch(source, () => {
  invalidate()
  error.value = undefined
  status.value = ''
})
onUnmounted(invalidate)

function clear() {
  invalidate()
  source.value = ''
  output.value = ''
  error.value = undefined
  status.value = ''
}

async function run(action: 'beautify' | 'compact') {
  invalidate()
  const job = request
  error.value = undefined
  status.value = ''
  busy.value = true
  const fail = (cause: unknown) => {
    if (job !== request) return
    busy.value = false
    const issue = describeError('無法處理 HTML，請檢查標籤或屬性。', cause)
    if (issue.line) {
      const lines = source.value.split('\n')
      if (issue.line > lines.length) {
        issue.line = lines.length
        issue.column = lines.at(-1)!.length + 1
      }
    }
    error.value = issue
  }
  const finish = (result: string) => {
    if (job !== request) return
    output.value = result
    busy.value = false
  }
  try {
    if (action === 'compact') {
      finish(await compactHtml(source.value))
      return
    }
    const process = new Worker(new URL('./format.worker.ts', import.meta.url), { type: 'module' })
    worker = process
    const cleanup = () => { process.terminate(); if (worker === process) worker = undefined }
    process.onmessage = ({ data }) => { cleanup(); if (data.error) fail(data.error); else finish(data.output) }
    process.onerror = event => { cleanup(); fail(event.message) }
    process.postMessage(source.value)
  } catch (cause) { fail(cause) }
}
async function copy() {
  try { await copyText(output.value); status.value = '已複製' }
  catch (cause) { error.value = describeError('無法複製，請手動選取輸出。', cause) }
}
</script>

<template>
  <section class="tool-body">
    <div class="toolbar">
      <Button variant="default" :disabled="busy" @click="run('beautify')"><WandSparkles :size="15" />美化</Button>
      <Button :disabled="busy" @click="run('compact')"><Minimize2 :size="15" />壓縮</Button>
      <Button :disabled="!output" @click="copy"><Clipboard :size="15" />{{ status || '複製' }}</Button>
      <Button @click="clear"><Trash2 :size="15" />清空</Button>
    </div>
    <ToolFeedback :error="error" :warning="warning" :status="busy ? '正在處理 HTML…' : status" />
    <div class="pane-grid">
      <section class="pane"><h2 class="pane-head">原始 HTML</h2><CodeEditor v-model="source" label="原始 HTML" :language="language" :error-line="error?.line" /></section>
      <section class="pane"><h2 class="pane-head">輸出結果</h2><CodeEditor :model-value="output" label="HTML 輸出" :language="language" readonly /></section>
    </div>
  </section>
</template>
