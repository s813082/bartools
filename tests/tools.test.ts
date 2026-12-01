import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { format } from 'sql-formatter'
import { compactSql, beautifySql, defaultSqlOptions } from '../src/tools/sql-format/format'
import { compactHtml } from '../src/tools/html-format/format'
import { compareJson, displayPath, parseEscapedJson } from '../src/tools/json-editor/structure'
import { saveDraft, storageKey, STORAGE_LIMIT } from '../src/shared/storage'
import { carousel, quantizeDurations } from '../src/tools/slack-emoji/engine/timeline'
import { fitAttempts, fitGif, mergeFrames, reduceFrames, type Frame } from '../src/tools/slack-emoji/engine/size-fit'
import { verticalParts } from '../src/tools/slack-emoji/engine/text-layout'
import { normalizeText } from '../src/tools/text-diff/compare'

describe('SQL', () => {
  it.each([
    ['tsql', 'select top 10 [id], [name] from [dbo].[Users] with (nolock) where id=1'],
    ['postgresql', "update profile set id = '7'::int where name ilike 'a%' returning *"],
  ] as const)('美化 %s', (dialect, input) => {
    expect(beautifySql(input, { ...defaultSqlOptions, dialect })).toBe(format(input, { language: dialect, tabWidth: 2, keywordCase: 'upper' }))
  })
  it('壓成單行並保留 GO、註解與字串空白', () => {
    const input = "SELECT 'a  b',\n [c  d] -- keep\n/* old\n comment */\n from T\n go 2\nSELECT '--ok' -- ends */\n"
    expect(compactSql(input)).toBe("SELECT 'a  b', [c  d] /* keep */ /* old comment */ from T\nGO 2\nSELECT '--ok' /* ends * / */")
    expect(compactSql('SELECT 1\r\n\tGO 3 -- 再跑\r\nSELECT 2')).toBe('SELECT 1\nGO 3 /* 再跑 */\nSELECT 2')
  })
  it('保留多行 PostgreSQL dollar quote 與跳脫引號', () => {
    expect(compactSql("select $$a\n  b$$,\n 'it''s  fine'", 'postgresql')).toBe("select $$a\n  b$$, 'it''s  fine'")
  })
  it('回報未閉合引號所在的行與欄', () => {
    expect(() => beautifySql("SELECT\n  id,\n  'abc")).toThrow('line 3, column 3')
  })
})

describe('HTML', () => {
  beforeAll(() => {
    // 瀏覽器發行檔在匯入時會檢查全域物件。
    vi.stubGlobal('window', globalThis)
    vi.stubGlobal('self', globalThis)
    vi.stubGlobal('location', { host: 'localhost' })
    vi.stubGlobal('XMLHttpRequest', class {
      open() { /* 瀏覽器發行檔只檢查開啟請求，沒有呼叫 send。 */ }
      responseType = ''
    })
  })
  afterAll(() => vi.unstubAllGlobals())
  it('壓縮時保留 pre、textarea、code 和行內分隔空白', async () => {
    const inner = '   第一行\n     第二行  '
    const output = await compactHtml('<div>\n  <!--刪除-->\n<pre>' + inner + '</pre>\n<textarea>' + inner + '</textarea>\n<code>' + inner +
      '</code>\n<span>甲</span> \n <span>乙</span>\n</div>')
    expect(output).not.toContain('刪除')
    for (const tag of ['pre', 'textarea', 'code']) expect(output).toContain('<' + tag + '>' + inner + '</' + tag + '>')
    expect(output).toContain('</span> <span>')
  })
})

describe('JSON', () => {
  it('解析外層跳脫後的結構和值', () => {
    const input = JSON.stringify(JSON.stringify({ user: 'barry', id: 1 }))
    expect(JSON.parse(parseEscapedJson(input))).toEqual({ user: 'barry', id: 1 })
    expect(parseEscapedJson(JSON.stringify('line\nbreak'))).toBe('"line\\nbreak"')
    expect(() => parseEscapedJson('{"a":1}')).toThrow('外層')
  })
  it('忽略物件鍵順序，陣列按位置比對並保留路徑型別', () => {
    expect(compareJson({ a: 1, b: 2, c: [1, 2] }, { c: [1, 2, 3], b: 3, a: 1, d: 4 }).map(item => [displayPath(item.path), item.kind]))
      .toEqual([['b', 'modified'], ['c[2]', 'added'], ['d', 'added']])
    expect(compareJson({ 'x.y': [1, 2] }, { 'x.y': [0, 1, 2] }).map(item => displayPath(item.path)))
      .toEqual(['["x.y"][0]', '["x.y"][1]', '["x.y"][2]'])
    expect(compareJson({ a: 1, b: false }, { b: false, a: 1 })).toEqual([])
  })
})

it('本機暫存上限以 UTF-8 計算，超過限制保留上一筆可還原草稿', () => {
  const store = new Map<string, string>()
  const adapter = { setItem: (key: string, value: string) => { store.set(key, value) }, removeItem: (key: string) => { store.delete(key) } }
  const key = storageKey('sql-format', 'source')
  const allowed = '字'.repeat(Math.floor(STORAGE_LIMIT / 3)) + 'ab'
  expect(saveDraft(adapter, key, allowed)).toBe('')
  expect(saveDraft(adapter, key, allowed + 'c')).toContain('500 KB')
  expect(store.get(key)).toBe(allowed)
  expect(saveDraft(adapter, key, '')).toBe('')
  expect(store.has(key)).toBe(false)
})

describe('GIF', () => {
  it('將輪播保留 400／400／400／600ms，每格以 10ms 量化', () => {
    expect(carousel('謝主隆恩', 'character').map(item => [item.value, item.duration]))
      .toEqual([['謝', 400], ['主', 400], ['隆', 400], ['恩', 600]])
    expect(quantizeDurations([405, 405, 405, 605])).toEqual([410, 400, 410, 600])
    expect(carousel('謝謝\n老闆', 'line').map(item => item.value)).toEqual(['謝謝', '老闆'])
    expect(carousel('謝謝 老闆', 'space').map(item => item.value)).toEqual(['謝謝', '老闆'])
  })
  it('先合併相同格，再降色、抽樣、縮小內容，嚴格小於 128000', () => {
    const frame = (group: number, color: number, delay: number): Frame => ({ group, rgba: new Uint8Array([color, 0, 0, 255]), delay })
    const input = [frame(0, 1, 20), frame(0, 1, 20), frame(0, 2, 50), frame(1, 3, 10)]
    expect(mergeFrames(input).map(item => item.delay)).toEqual([40, 50, 10])
    expect(reduceFrames(mergeFrames(input), 2).map(item => [item.group, item.delay])).toEqual([[0, 90], [1, 10]])
    expect(fitAttempts.map(item => [item.colors, item.stride, item.size])).toEqual([
      [256, 1, 128], [128, 1, 128], [64, 1, 128], [32, 1, 128],
      [32, 2, 128], [32, 3, 128], [32, 4, 128], [32, 6, 128],
      [32, 6, 112], [32, 6, 96], [32, 6, 80], [32, 6, 64],
    ])
    const steps: unknown[] = []
    const result = fitGif(input, (frames, attempt) => {
      expect(frames.reduce((total, item) => total + item.delay, 0)).toBe(100)
      steps.push(attempt)
      return new Uint8Array(attempt.size === 96 ? 127_999 : 128_000)
    })
    expect(steps).toEqual(fitAttempts.slice(0, 10))
    expect(result.result).toMatchObject({ colors: 32, stride: 6, size: 96, bytes: 127_999 })
  })
  it('直書保留 grapheme、合併拉丁字串並標識全形標點', () => {
    expect(verticalParts('謝ABC42，👩🏽‍💻e\u0301。')).toEqual([
      { text: '謝', rotated: false, punctuation: false },
      { text: 'ABC42', rotated: true, punctuation: false },
      { text: '，', rotated: false, punctuation: true },
      { text: '👩🏽‍💻', rotated: false, punctuation: false },
      { text: 'e\u0301', rotated: true, punctuation: false },
      { text: '。', rotated: false, punctuation: true },
    ])
  })
})

it('文本正規化保留行界與原始輸入', () => {
  const draft = ' Hello  World\t\n  SECOND '
  expect(normalizeText(draft, true, true)).toBe('hello world\nsecond')
  expect(draft).toBe(' Hello  World\t\n  SECOND ')
})
