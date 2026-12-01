<script setup lang="ts">
import type { ToolError } from './feedback'
defineProps<{ error?: ToolError; warning?: string; status?: string }>()
</script>
<template>
  <div v-if="error" class="notice notice-error" role="alert">
    <p>{{ error.summary }}<template v-if="error.line">（第 {{ error.line }} 行<template v-if="error.column">，第 {{ error.column }} 欄</template>）</template></p>
    <details v-if="error.details"><summary>原始錯誤</summary><pre>{{ error.details }}</pre></details>
  </div>
  <p v-if="warning" class="notice" role="status">{{ warning }}</p>
  <p v-if="status" class="notice" role="status">{{ status }}</p>
</template>
