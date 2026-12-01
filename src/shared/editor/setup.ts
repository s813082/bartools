import { basicSetup } from 'codemirror'
import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { syntaxHighlighting } from '@codemirror/language'
import { oneDarkHighlightStyle } from '@codemirror/theme-one-dark'

export const editorPhrases = EditorState.phrases.of({
  'Find': '尋找', 'Replace': '取代', 'next': '下一個', 'previous': '上一個',
  'all': '全部', 'match case': '區分大小寫', 'by word': '全字相符', 'regexp': '正規表示式',
  'replace': '取代', 'replace all': '全部取代', 'close': '關閉', 'Go to line': '前往行號',
  'unfold': '展開', 'fold': '摺疊', 'folded code': '已摺疊的程式碼',
  'replaced $ matches': '已取代 $ 處', 'to': '到', 'go': '前往',
  'Expand $ unchanged lines': '展開 $ 行未變更內容', 'Control character': '控制字元',
  'accept': '接受', 'reject': '拒絕',
})

const commonTheme = EditorView.theme({
  '&': { backgroundColor: 'var(--color-paper-3)', color: 'var(--color-ink)' },
  '.cm-gutters': { backgroundColor: 'var(--color-paper-2)', color: 'var(--color-muted)', borderColor: 'var(--color-ink)', borderRightWidth: 'var(--rule-bar)' },
  '.cm-content': { caretColor: 'var(--color-accent)', paddingBlock: 'var(--space-xs)' },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--color-accent)' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': { background: 'color-mix(in oklch, var(--color-accent) 24%, var(--color-paper-3))' },
  '.cm-panels': { backgroundColor: 'var(--color-paper-2)', color: 'var(--color-ink)' },
  '.cm-activeLine, .cm-activeLineGutter': { background: 'var(--color-paper-2)' },
  '&.cm-focused': { outline: '2px solid var(--color-focus)', outlineOffset: '-2px' },
})

export const editorSetup = [basicSetup, editorPhrases, commonTheme]
export const editorTheme = () => document.documentElement.classList.contains('dark') ? syntaxHighlighting(oneDarkHighlightStyle) : []
