<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { EditorView } from '@codemirror/view'
import { createJSONEditor, jmespathQueryLanguage, type Content, type Mode, type JSONEditorPropsOptional } from 'vanilla-jsoneditor'
import 'vanilla-jsoneditor/themes/jse-theme-dark.css'
import { Maximize, Minimize, Upload } from 'lucide-vue-next'
import Button from '@/components/ui/Button.vue'
import { readTextFile } from '@/shared/storage'

const props = defineProps<{ modelValue: string; label: string; mode: Mode }>()
const emit = defineEmits<{ 'update:modelValue': [text: string]; 'file-error': [error: unknown] }>()
const host = ref<HTMLDivElement>()
const container = ref<HTMLElement>()
const fileInput = ref<HTMLInputElement>()
const fullscreen = ref(false)
const dark = ref(document.documentElement.classList.contains('dark'))
let editor: ReturnType<typeof createJSONEditor> | undefined
let observer: MutationObserver | undefined
let previous = props.modelValue
let selectionJob = 0

function asText(content: Content) {
  return 'text' in content ? content.text : JSON.stringify(content.json, null, 2) ?? ''
}

const onChange: JSONEditorPropsOptional['onChange'] = content => {
  previous = asText(content)
  emit('update:modelValue', previous)
}
onMounted(() => {
  if (!host.value) return
  editor = createJSONEditor({
    target: host.value,
    props: {
      content: { text: props.modelValue }, mode: props.mode, ariaLabel: props.label + ' JSON',
      onChange,
      onError: (error: Error) => emit('file-error', error),
      askToFormat: false, queryLanguageId: 'jmespath', queryLanguages: [jmespathQueryLanguage],
    },
  })
  observer = new MutationObserver(() => { dark.value = document.documentElement.classList.contains('dark') })
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  document.addEventListener('fullscreenchange', syncFullscreen)
})
watch(() => props.modelValue, text => {
  if (text === previous) return
  previous = text
  editor?.update({ text })
})
onUnmounted(() => {
  selectionJob++
  observer?.disconnect()
  document.removeEventListener('fullscreenchange', syncFullscreen)
  void editor?.destroy()
})

function syncFullscreen() { fullscreen.value = document.fullscreenElement === container.value }
async function toggleFullscreen() {
  try {
    if (fullscreen.value) await document.exitFullscreen()
    else await container.value?.requestFullscreen()
  } catch (error) { emit('file-error', error) }
}
async function locate(path: (string | number)[]) {
  if (!editor) return
  const job = ++selectionJob
  try {
    for (let i = 0; i < path.length; i++) editor.expand(path.slice(0, i).map(String))
    if (job === selectionJob) await editor.scrollTo(path.map(String))
  } catch { /* 此節點可能只存在於另一側 */ }
}
async function loadFile(file?: File) {
  if (!file) return
  try { emit('update:modelValue', await readTextFile(file)) }
  catch (error) { emit('file-error', error) }
}
function drop(event: DragEvent) {
  if (!event.dataTransfer?.files.length) return
  event.preventDefault()
  event.stopPropagation()
  void loadFile(event.dataTransfer.files[0])
}
function read() {
  const root = host.value?.querySelector<HTMLElement>('.jse-text-mode .cm-editor')
  const view = root ? EditorView.findFromDOM(root) : undefined
  return view?.state.doc.toString() ?? (editor ? asText(editor.get()) : props.modelValue)
}
defineExpose({ locate, read })
</script>

<template>
  <section ref="container" class="pane json-column" @dragover.capture="event => { if (event.dataTransfer?.types.includes('Files')) event.preventDefault() }" @drop.capture="drop">
    <div class="pane-head">
      <h2>{{ label }}</h2>
      <div class="toolbar">
        <slot />
        <input ref="fileInput" type="file" accept=".json,.txt,application/json,text/plain" hidden @change="loadFile(fileInput?.files?.[0]); if (fileInput) fileInput.value = ''" />
        <Button size="icon" variant="ghost" :aria-label="label + '開啟檔案'" :title="label + '開啟檔案'" @click="fileInput?.click()"><Upload :size="15" /></Button>
        <Button size="icon" variant="ghost" :aria-label="fullscreen ? '退出全螢幕' : label + '全螢幕'" @click="toggleFullscreen"><Minimize v-if="fullscreen" :size="15" /><Maximize v-else :size="15" /></Button>
      </div>
    </div>
    <div ref="host" class="json-pane" :class="{ 'jse-theme-dark': dark }"></div>
  </section>
</template>
