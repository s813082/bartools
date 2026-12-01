import { formatDialect, mysql, postgresql, sql, transactsql } from 'sql-formatter'

const dialects = { tsql: transactsql, postgresql, mysql, sql }
export type SqlDialect = keyof typeof dialects
export type KeywordCase = 'upper' | 'lower' | 'preserve'
export interface SqlOptions { dialect: SqlDialect; indent: '2' | '4' | 'tab'; keywordCase: KeywordCase }
export const defaultSqlOptions: SqlOptions = { dialect: 'tsql', indent: '2', keywordCase: 'upper' }

function sqlError(text: string, index: number, message: string): never {
  const prefix = text.slice(0, index)
  throw new Error(message + ' (line ' + (prefix.split('\n').length) + ', column ' + (index - prefix.lastIndexOf('\n')) + ')')
}

function scanSql(text: string, dialect: SqlDialect, singleLine: boolean) {
  let result = ''
  let gap = false
  let position = 0
  const parentheses: number[] = []
  const dollar = /\$(?:[a-z_]\w*)?\$/iy
  const go = /[ \t]*(GO(?:[ \t]+\d+)?)[ \t]*(?:(--[^\r\n]*)|(\/\*[^\r\n]*?\*\/))?[ \t]*(?=\r?\n|$)/iy
  const space = /[^\S\n]+|\n/y
  const chunk = /[^\s'"\x60[\]$#()/;\-]+/y
  const newlineSpace = /[ \t]*(?:\r\n|\r|\n)[ \t]*/g

  function blockComment(value: string) {
    return '/* ' + value.trim().replaceAll('/*', '/ *').replaceAll('*/', '* /') + ' */'
  }

  function append(piece: string) {
    if (!singleLine) return
    if (gap && result && !result.endsWith('\n')) result += ' '
    result += piece
    gap = false
  }
  while (position < text.length) {
    const start = position
    const char = text[position]
    if (dialect === 'tsql' && (position === 0 || text[position - 1] === '\n')) {
      go.lastIndex = position
      const batch = go.exec(text)
      if (batch) {
        const note = batch[2] ? ' ' + blockComment(batch[2].slice(2)) : batch[3] ? ' ' + batch[3] : ''
        if (singleLine) result = (result.trimEnd() ? result.trimEnd() + '\n' : '') + batch[1].replace(/^go/i, 'GO') + note + '\n'
        gap = false
        position = go.lastIndex
        continue
      }
    }
    if (/\s/.test(char)) {
      space.lastIndex = position
      space.exec(text)
      position = space.lastIndex
      gap = true
      continue
    }
    const dashComment = text.startsWith('--', position) && (dialect !== 'mysql' || /[\s\x00-\x1f]/.test(text[position + 2] ?? '\n'))
    const hashComment = dialect === 'mysql' && char === '#'
    if (dashComment || hashComment) {
      const end = text.slice(position).search(/[\r\n]/)
      position = end < 0 ? text.length : position + end
      append(blockComment(text.slice(start + (hashComment ? 1 : 2), position)))
      gap = true
      continue
    }
    if (text.startsWith('/*', position)) {
      let depth = 1
      position += 2
      while (position < text.length && depth) {
        if (text.startsWith('*/', position)) { depth--; position += 2 }
        else if ((dialect === 'postgresql' || dialect === 'tsql') && text.startsWith('/*', position)) { depth++; position += 2 }
        else position++
      }
      if (depth) sqlError(text, start, '區塊註解未結束')
      append(text.slice(start, position).replace(newlineSpace, ' '))
      continue
    }
    if (dialect === 'postgresql' && char === '$' && !/[\w$]/.test(text[position - 1] ?? '')) {
      dollar.lastIndex = position
      const quoted = dollar.exec(text)
      if (quoted) {
        const end = text.indexOf(quoted[0], dollar.lastIndex)
        if (end < 0) sqlError(text, start, '字串未結束')
        position = end + quoted[0].length
        append(text.slice(start, position))
        continue
      }
    }
    const bracket = dialect === 'tsql' && char === '['
    if (char === "'" || char === '"' || (dialect === 'mysql' && char === '\x60') || bracket) {
      const closer = bracket ? ']' : char
      const escaped = dialect === 'mysql' || (dialect === 'postgresql' && char === "'" && /(?:^|[^\w])e$/i.test(text.slice(Math.max(0, position - 2), position)))
      let closed = false
      for (position++; position < text.length; position++) {
        if (escaped && text[position] === '\\') position++
        else if (text[position] === closer) {
          if (text[position + 1] === closer) position++
          else { position++; closed = true; break }
        }
      }
      if (!closed) sqlError(text, start, '引號未結束')
      append(text.slice(start, position))
      continue
    }
    if (char === '(') parentheses.push(position)
    if (char === ')' && parentheses.pop() === undefined) sqlError(text, start, '缺少左括號')
    chunk.lastIndex = position
    const word = chunk.exec(text)
    position = word ? chunk.lastIndex : position + 1
    append(text.slice(start, position))
  }
  const unclosed = parentheses.at(-1)
  if (unclosed !== undefined) sqlError(text, unclosed, '缺少右括號')
  return result.trim()
}

export function beautifySql(source: string, options = defaultSqlOptions) {
  scanSql(source, options.dialect, false)
  return formatDialect(source, {
    dialect: dialects[options.dialect],
    tabWidth: options.indent === '4' ? 4 : 2,
    useTabs: options.indent === 'tab',
    keywordCase: options.keywordCase,
  })
}

export function compactSql(source: string, dialect: SqlDialect = 'tsql') {
  return scanSql(source, dialect, true)
}
