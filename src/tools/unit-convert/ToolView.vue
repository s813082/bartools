<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Clipboard } from 'lucide-vue-next'
import Button from '@/components/ui/Button.vue'
import ToolFeedback from '@/shared/ToolFeedback.vue'
import { copyText, describeError, type ToolError } from '@/shared/feedback'
import { useDraft } from '@/shared/useDraft'
import { convertUnit, displayNumber, parseValue, plainNumber, unitCategories } from './units'

const { value: saved } = useDraft('unit-convert', 'state')
const state = ref({ category: 'time', value: '1', unit: 'day' })
try {
  const restored = JSON.parse(saved.value || '{}')
  const category = unitCategories.find(item => item.id === restored.category)
  if (category) state.value = { category: category.id, value: String(restored.value ?? '1'), unit: category.units.some(unit => unit.id === restored.unit) ? restored.unit : category.defaultUnit }
} catch { /* 使用預設值 */ }
watch(state, current => { saved.value = JSON.stringify(current) }, { deep: true })

const category = computed(() => unitCategories.find(item => item.id === state.value.category)!)
const source = computed(() => category.value.units.find(unit => unit.id === state.value.unit)!)
const amount = computed(() => parseValue(state.value.value))
const rows = computed(() => amount.value === undefined ? [] : category.value.units.map(unit => {
  const value = convertUnit(amount.value!, source.value, unit)
  return { unit, shown: displayNumber(value), plain: plainNumber(value) }
}))
const invalid = computed(() => state.value.value.trim() !== '' && amount.value === undefined)
const error = ref<ToolError>()
const copied = ref('')

function pick(id: string) {
  const next = unitCategories.find(item => item.id === id)!
  state.value = { category: id, value: state.value.value, unit: next.defaultUnit }
}
async function copy(text: string, id: string) {
  error.value = undefined
  try { await copyText(text); copied.value = id }
  catch (cause) { error.value = describeError('無法複製，請手動選取數字。', cause) }
}
watch(state, () => { copied.value = '' }, { deep: true })
</script>

<template>
  <section class="tool-body">
    <div class="segmented" role="group" aria-label="換算類別">
      <Button v-for="item in unitCategories" :key="item.id" :aria-pressed="state.category === item.id" @click="pick(item.id)">{{ item.label }}</Button>
    </div>
    <div class="toolbar">
      <label>數值<input v-model="state.value" type="text" inputmode="decimal" aria-label="數值" spellcheck="false" autocomplete="off" /></label>
      <label>單位<select v-model="state.unit" aria-label="輸入單位"><option v-for="unit in category.units" :key="unit.id" :value="unit.id">{{ unit.label }}</option></select></label>
    </div>
    <p v-if="invalid" class="notice notice-error" role="alert">請輸入數字，例如 1、1,000 或 1.5e3。</p>
    <ToolFeedback :error="error" />
    <section class="pane">
      <h2 class="pane-head">{{ category.label }}換算結果<span>點結果即可複製</span></h2>
      <table class="result-table">
        <thead><tr><th>單位</th><th>結果</th></tr></thead>
        <tbody>
          <tr v-for="row in rows" :key="row.unit.id" :class="{ 'row-source': row.unit.id === state.unit }">
            <th scope="row">{{ row.unit.label }}</th>
            <td><button type="button" class="copy-cell" :aria-label="'複製 ' + row.unit.label + ' ' + row.plain" @click="copy(row.plain, row.unit.id)">{{ row.shown }}<span v-if="copied === row.unit.id" class="copied">已複製</span></button></td>
          </tr>
        </tbody>
      </table>
      <p v-if="!rows.length" class="notice pane-note">輸入數值後會在這裡列出全部單位。</p>
    </section>
    <p v-if="category.note" class="notice">{{ category.note }}</p>
  </section>
</template>
