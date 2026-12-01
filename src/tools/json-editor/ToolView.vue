<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { ArrowLeft, ArrowRight, GitCompare } from 'lucide-vue-next'
import type { Mode } from 'vanilla-jsoneditor'
import Button from '@/components/ui/Button.vue'
import ToolFeedback from '@/shared/ToolFeedback.vue'
import { describeError, type ToolError } from '@/shared/feedback'
import { useDraft } from '@/shared/useDraft'
import JsonPanel from './JsonPanel.vue'
import { compareJson, displayPath, parseEscapedJson, type JsonChange } from './structure'

const { value: left, warning: leftWarning, flush: flushLeft } = useDraft('json-editor', 'left')
const { value: right, warning: rightWarning, flush: flushRight } = useDraft('json-editor', 'right')
const leftMode = 'text' as Mode
const rightMode = 'tree' as Mode
const leftPanel = ref<InstanceType<typeof JsonPanel>>()
const rightPanel = ref<InstanceType<typeof JsonPanel>>()
const comparing = ref(false)
const changes = ref<JsonChange[]>([])
const error = ref<ToolError>()
const status = ref('')
const labels = { added: '新增', removed: '刪除', modified: '修改' }

function current(side: 'left' | 'right') {
  return side === 'left' ? (leftPanel.value?.read() ?? left.value) : (rightPanel.value?.read() ?? right.value)
}

function syncDrafts() {
  left.value = current('left')
  right.value = current('right')
  flushLeft()
  flushRight()
}
onBeforeRouteLeave(syncDrafts)
onMounted(() => window.addEventListener('pagehide', syncDrafts, true))
onUnmounted(() => window.removeEventListener('pagehide', syncDrafts, true))

function compare() {
  error.value = undefined
  changes.value = []
  let side = '左側'
  try {
    const parsedLeft = JSON.parse(current('left'))
    side = '右側'
    changes.value = compareJson(parsedLeft, JSON.parse(current('right')))
  } catch (cause) { error.value = describeError(side + '的 JSON 格式有誤。請修正後再比對。', cause) }
}
function toggleCompare() {
  comparing.value = !comparing.value
  error.value = undefined
  if (comparing.value) compare()
}
watch([left, right], () => { if (comparing.value) compare() })
function copy(side: 'left' | 'right') {
  if (side === 'left') left.value = current('right')
  else right.value = current('left')
  status.value = side === 'left' ? '已複製到左側' : '已複製到右側'
}
function unescape(side: 'left' | 'right') {
  const field = side === 'left' ? left : right
  error.value = undefined
  status.value = ''
  try {
    field.value = parseEscapedJson(current(side))
    status.value = '已解析跳脫字串'
  } catch (cause) { error.value = describeError('無法解析跳脫字串，請輸入有雙引號的 JSON 字串。', cause) }
}
function panelError(cause: unknown) { error.value = describeError('無法完成編輯器操作。', cause) }
function locate(change: JsonChange) {
  if (change.kind !== 'added') void leftPanel.value?.locate(change.path)
  if (change.kind !== 'removed') void rightPanel.value?.locate(change.path)
}
</script>

<template>
  <section class="tool-body">
    <ToolFeedback :error="error" :warning="leftWarning || rightWarning" :status="status" />
    <div class="pane-grid json-grid">
      <JsonPanel ref="leftPanel" v-model="left" :mode="leftMode" label="左側" @file-error="panelError">
        <Button variant="ghost" @click="unescape('left')">解析跳脫字串</Button>
      </JsonPanel>
      <div class="json-middle" role="group" aria-label="雙欄操作">
        <Button size="icon" title="複製到右側" aria-label="複製到右側" @click="copy('right')"><ArrowRight :size="17" /></Button>
        <Button size="icon" title="複製到左側" aria-label="複製到左側" @click="copy('left')"><ArrowLeft :size="17" /></Button>
        <Button size="icon" title="結構比對" aria-label="結構比對" :aria-pressed="comparing" @click="toggleCompare"><GitCompare :size="17" /></Button>
      </div>
      <JsonPanel ref="rightPanel" v-model="right" :mode="rightMode" label="右側" @file-error="panelError">
        <Button variant="ghost" @click="unescape('right')">解析跳脫字串</Button>
      </JsonPanel>
    </div>
    <section v-if="comparing && !error" class="pane json-results" aria-label="JSON 結構差異">
      <h2>{{ changes.length ? changes.length + ' 處結構差異' : '結構相同' }}</h2>
      <ul v-if="changes.length">
        <li v-for="item in changes" :key="JSON.stringify(item.path)" :class="'change-' + item.kind">
          <span>{{ labels[item.kind] }}</span>
          <button type="button" class="underline" @click="locate(item)"><code>{{ displayPath(item.path) }}</code></button>
          <code v-if="item.before !== undefined">{{ JSON.stringify(item.before) }}</code>
          <span v-if="item.kind === 'modified'" aria-hidden="true">→</span>
          <code v-if="item.after !== undefined">{{ JSON.stringify(item.after) }}</code>
        </li>
      </ul>
    </section>
  </section>
</template>
