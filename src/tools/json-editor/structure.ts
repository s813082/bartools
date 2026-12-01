import { diff } from 'jsondiffpatch'

export function formatJson(source: string) {
  return source.trim() ? JSON.stringify(JSON.parse(source), null, 2) : ''
}

export function parseEscapedJson(source: string): string {
  const decoded: unknown = JSON.parse(source)
  if (typeof decoded !== 'string') throw new Error('外層必須是 JSON 字串，例如包在雙引號中的跳脫字串。')
  try { return JSON.stringify(JSON.parse(decoded), null, 2) }
  catch { return JSON.stringify(decoded) }
}

export interface JsonChange {
  path: (string | number)[]
  kind: 'added' | 'removed' | 'modified'
  before?: unknown
  after?: unknown
}

function isObject(value: unknown): value is Record<string | number, unknown> {
  return value !== null && typeof value === 'object'
}

export function compareJson(before: unknown, after: unknown) {
  const changes: JsonChange[] = []
  function visit(left: unknown, right: unknown, path: JsonChange['path']) {
    if (isObject(left) && isObject(right) && Array.isArray(left) === Array.isArray(right)) {
      const keys = new Set([...Object.keys(left), ...Object.keys(right)])
      for (const key of keys) {
        const next = [...path, Array.isArray(left) ? Number(key) : key]
        if (!Object.hasOwn(left, key)) changes.push({ path: next, kind: 'added', after: right[key] })
        else if (!Object.hasOwn(right, key)) changes.push({ path: next, kind: 'removed', before: left[key] })
        else visit(left[key], right[key], next)
      }
    } else if (diff(left, right)) {
      changes.push({ path, kind: 'modified', before: left, after: right })
    }
  }
  visit(before, after, [])
  return changes
}

export function displayPath(path: JsonChange['path']) {
  return path.reduce<string>((value, key) => {
    if (typeof key === 'number') return value + '[' + key + ']'
    return /^[\p{L}_$][\p{L}\p{N}_$]*$/u.test(key)
      ? value + (value ? '.' : '') + key
      : value + '[' + JSON.stringify(key) + ']'
  }, '') || '根節點'
}
