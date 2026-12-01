<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { sql, MSSQL, PostgreSQL, MySQL, StandardSQL } from '@codemirror/lang-sql'
import { Clipboard, Minimize2, WandSparkles } from 'lucide-vue-next'
import Button from '@/components/ui/Button.vue'
import CodeEditor from '@/shared/editor/CodeEditor.vue'
import ToolFeedback from '@/shared/ToolFeedback.vue'
import { copyText, describeError, type ToolError } from '@/shared/feedback'
import { useDraft } from '@/shared/useDraft'
import { beautifySql, compactSql, defaultSqlOptions, type SqlOptions } from './format'

const { value: source, warning } = useDraft('sql-format', 'source')
const { value: savedOptions } = useDraft('sql-format', 'options')
let settings = { ...defaultSqlOptions }
try { settings = { ...settings, ...JSON.parse(savedOptions.value || '{}') } } catch { /* 使用預設值 */ }
const options = ref<SqlOptions>(settings)
const dialects = { tsql: MSSQL, postgresql: PostgreSQL, mysql: MySQL, sql: StandardSQL }
const language = computed(() => sql({ dialect: dialects[options.value.dialect] }))
const output = ref('')
const error = ref<ToolError>()
const status = ref('')
const operation = ref<'beautify' | 'compact'>()
watch(options, current => {
  savedOptions.value = JSON.stringify(current)
  if (operation.value) run(operation.value)
}, { deep: true })
watch(source, () => { error.value = undefined; status.value = '' })

function run(action: 'beautify' | 'compact') {
  operation.value = action
  error.value = undefined
  status.value = ''
  try { output.value = action === 'beautify' ? beautifySql(source.value, options.value) : compactSql(source.value, options.value.dialect) }
  catch (cause) { error.value = describeError('無法處理 SQL，請檢查語法。', cause) }
}
async function copy() {
  try { await copyText(output.value); status.value = '已複製' }
  catch (cause) { error.value = describeError('無法複製，請手動選取輸出。', cause) }
}
</script>

<template>
  <section class="tool-body">
    <div class="toolbar">
      <label>語法<select v-model="options.dialect"><option value="tsql">T-SQL</option><option value="postgresql">PostgreSQL</option><option value="mysql">MySQL</option><option value="sql">標準 SQL</option></select></label>
      <label>縮排<select v-model="options.indent"><option value="2">2 空白</option><option value="4">4 空白</option><option value="tab">Tab</option></select></label>
      <label>關鍵字<select v-model="options.keywordCase"><option value="upper">大寫</option><option value="lower">小寫</option><option value="preserve">保留原樣</option></select></label>
      <Button variant="default" @click="run('beautify')"><WandSparkles :size="15" />美化</Button>
      <Button @click="run('compact')"><Minimize2 :size="15" />壓縮成一行</Button>
      <Button :disabled="!output" @click="copy"><Clipboard :size="15" />{{ status || '複製' }}</Button>
    </div>
    <ToolFeedback :error="error" :warning="warning" :status="status" />
    <div class="pane-grid">
      <section class="pane"><h2 class="pane-head">原始 SQL</h2><CodeEditor v-model="source" label="原始 SQL" :language="language" :error-line="error?.line" /></section>
      <section class="pane"><h2 class="pane-head">輸出結果</h2><CodeEditor :model-value="output" label="SQL 輸出" :language="language" readonly /></section>
    </div>
  </section>
</template>
