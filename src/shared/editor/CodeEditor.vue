<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { Compartment, EditorState, Transaction, type Extension } from '@codemirror/state'
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view'
import { editorSetup, editorTheme } from './setup'

const props = defineProps<{ modelValue: string; label: string; language?: Extension; readonly?: boolean; errorLine?: number }>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
const host = ref<HTMLDivElement>()
const language = new Compartment()
const theme = new Compartment()
const error = new Compartment()
let view: EditorView | undefined
let observer: MutationObserver | undefined

function errorDecoration(): Extension {
  return EditorView.decorations.of(current => {
    if (!props.errorLine || props.errorLine > current.state.doc.lines) return Decoration.none
    const decoration: DecorationSet = Decoration.set([Decoration.line({ class: 'cm-error-line' }).range(current.state.doc.line(props.errorLine).from)])
    return decoration
  })
}

onMounted(() => {
  view = new EditorView({
    parent: host.value,
    state: EditorState.create({
      doc: props.modelValue,
      extensions: [
        editorSetup, theme.of(editorTheme()), language.of(props.language ?? []), error.of(errorDecoration()),
        EditorView.lineWrapping, EditorView.contentAttributes.of({ 'aria-label': props.label }),
        EditorState.readOnly.of(Boolean(props.readonly)),
        EditorView.updateListener.of(update => {
          if (update.docChanged) emit('update:modelValue', update.state.doc.toString())
        }),
      ],
    }),
  })
  observer = new MutationObserver(() => view?.dispatch({ effects: theme.reconfigure(editorTheme()) }))
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
})
watch(() => props.modelValue, value => {
  if (!view || value === view.state.doc.toString()) return
  view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value }, annotations: Transaction.addToHistory.of(false) })
})
watch(() => props.language, value => view?.dispatch({ effects: language.reconfigure(value ?? []) }))
watch(() => props.errorLine, line => {
  if (!view) return
  const position = line && line <= view.state.doc.lines ? view.state.doc.line(line).from : undefined
  view.dispatch({ effects: [error.reconfigure(errorDecoration()), ...(position === undefined ? [] : [EditorView.scrollIntoView(position, { y: 'center' })])] })
})
onUnmounted(() => { observer?.disconnect(); view?.destroy() })
</script>

<template><div ref="host" class="code-editor"></div></template>
