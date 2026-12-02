import type { Component } from 'vue'
import { Binary, Braces, CalendarDays, CodeXml, Database, FileDiff, Monitor, Ruler, Smile } from 'lucide-vue-next'

export const categories = {
  data: '資料', web: '網頁', text: '文字', convert: '換算', media: '影像',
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
  { id: 'encode', category: 'text', title: '編碼轉換', description: 'URL、Base64、Unicode 與 ASCII 的編碼和還原。', keywords: ['url', 'base64', 'unicode', 'ascii', 'encode', 'decode', 'escape', '編碼', '解碼', '亂碼', '還原', '低調馬'], icon: Binary, load: () => import('./encode/ToolView.vue') },
  { id: 'unit-convert', category: 'convert', title: '單位轉換', description: '時間、長度、重量、面積、體積與資料量換算。', keywords: ['unit', 'convert', 'time', 'second', 'millisecond', 'ping', 'byte', '單位', '換算', '坪', '台斤', '秒', '毫秒'], icon: Ruler, load: () => import('./unit-convert/ToolView.vue') },
  { id: 'date-calc', category: 'convert', title: '日期計算', description: '日期相差、加減、工作日與 Unix 時間戳互轉。', keywords: ['date', 'diff', 'timestamp', 'unix', 'workday', '日期', '天數', '相差', '工作日', '時間戳'], icon: CalendarDays, load: () => import('./date-calc/ToolView.vue') },
  { id: 'slack-emoji', category: 'media', title: 'Slack Emoji GIF 工房', description: '將文字、圖片或短片製成 Slack 表情。', keywords: ['slack', 'emoji', 'gif', 'png', '表情', '輪播'], icon: Smile, load: () => import('./slack-emoji/ToolView.vue') },
]
