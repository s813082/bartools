import type { Component } from 'vue'
import { Braces, CodeXml, Database, FileDiff, Monitor, Smile } from 'lucide-vue-next'

export const categories = {
  data: '資料', web: '網頁', text: '文字', media: '影像',
} as const

export interface ToolDefinition {
  id: string
  category: keyof typeof categories
  title: string
  description: string
  keywords: readonly string[]
  icon: Component
  load: () => Promise<{ default: Component }>
}

export const tools: ToolDefinition[] = [
  { id: 'sql-format', category: 'data', title: 'SQL 格式化', description: '美化查詢或將每個批次壓成一行。', keywords: ['sql', 'tsql', 'query', 'postgres', 'mysql', '美化', '壓縮'], icon: Database, load: () => import('./sql-format/ToolView.vue') },
  { id: 'json-editor', category: 'data', title: 'JSON 編輯器', description: '雙欄編輯、修復和比對 JSON 結構。', keywords: ['json', 'tree', 'table', 'diff', '結構'], icon: Braces, load: () => import('./json-editor/ToolView.vue') },
  { id: 'html-format', category: 'web', title: 'HTML 格式化', description: '整理標記縮排，或移除多餘空白。', keywords: ['html', 'prettier', 'minify', '美化', '壓縮'], icon: CodeXml, load: () => import('./html-format/ToolView.vue') },
  { id: 'html-preview', category: 'web', title: 'HTML 預覽', description: '即時執行網頁並切換預覽寬度。', keywords: ['html', 'preview', 'iframe', 'javascript', '沙箱'], icon: Monitor, load: () => import('./html-preview/ToolView.vue') },
  { id: 'text-diff', category: 'text', title: '文本比對', description: '逐行、逐字找出兩份文本的差異。', keywords: ['diff', 'compare', 'text', 'merge', '文字', '差異'], icon: FileDiff, load: () => import('./text-diff/ToolView.vue') },
  { id: 'slack-emoji', category: 'media', title: 'Slack Emoji GIF 工房', description: '將文字、圖片或短片製成 Slack 表情。', keywords: ['slack', 'emoji', 'gif', 'png', '表情', '輪播'], icon: Smile, load: () => import('./slack-emoji/ToolView.vue') },
]
