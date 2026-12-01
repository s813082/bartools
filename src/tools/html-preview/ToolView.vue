<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { html } from '@codemirror/lang-html'
import { Laptop, Smartphone, Tablet } from 'lucide-vue-next'
import Button from '@/components/ui/Button.vue'
import CodeEditor from '@/shared/editor/CodeEditor.vue'
import ToolFeedback from '@/shared/ToolFeedback.vue'
import { useDraft } from '@/shared/useDraft'

const { value: source, warning } = useDraft('html-preview', 'source')
const { value: width } = useDraft('html-preview', 'width', '100%')
const language = html()
const documentHtml = ref(source.value)
let timer: ReturnType<typeof setTimeout> | undefined
watch(source, value => {
  clearTimeout(timer)
  timer = setTimeout(() => { documentHtml.value = value }, 220)
})
// 沙箱 iframe 在獨立程序，鍵盤 Tab 進入時父頁的 :focus-within 不會成立，改由 window blur 判斷
const frame = ref<HTMLIFrameElement>()
const previewFocused = ref(false)
const onBlur = () => setTimeout(() => { previewFocused.value = !!frame.value && document.activeElement === frame.value })
const onFocus = () => { previewFocused.value = false }
onMounted(() => { window.addEventListener('blur', onBlur); window.addEventListener('focus', onFocus) })
onUnmounted(() => { clearTimeout(timer); window.removeEventListener('blur', onBlur); window.removeEventListener('focus', onFocus) })
</script>

<template>
  <section class="tool-body">
    <p class="notice">預覽可能對外連線。預覽中的程式無法存取工具箱的資料。</p>
    <ToolFeedback :warning="warning" />
    <div class="pane-grid">
      <section class="pane"><h2 class="pane-head">原始 HTML</h2><CodeEditor v-model="source" label="原始 HTML" :language="language" /></section>
      <section class="pane">
        <header class="pane-head">
          <h2>預覽</h2>
          <div class="toolbar" role="group" aria-label="預覽寬度"><span class="segmented">
            <Button size="icon" aria-label="手機 375px" title="手機 375px" :aria-pressed="width === '375px'" @click="width = '375px'"><Smartphone :size="15" /></Button>
            <Button size="icon" aria-label="平板 768px" title="平板 768px" :aria-pressed="width === '768px'" @click="width = '768px'"><Tablet :size="15" /></Button>
            <Button size="icon" aria-label="桌機 100%" title="桌機 100%" :aria-pressed="width === '100%'" @click="width = '100%'"><Laptop :size="15" /></Button></span>
            <output aria-label="目前寬度">{{ width }}</output>
          </div>
        </header>
        <div class="preview-scroll" :data-focused="previewFocused || undefined"><p v-if="!documentHtml.trim()" class="notice preview-empty">在左側輸入 HTML，這裡會即時顯示結果。</p><iframe v-else ref="frame" title="HTML 預覽" sandbox="allow-scripts allow-modals allow-forms" :style="{ width }" :srcdoc="documentHtml"></iframe></div>
      </section>
    </div>
  </section>
</template>
