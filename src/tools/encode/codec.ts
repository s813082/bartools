export type Direction = 'encode' | 'decode'

// ---------- URL ----------
export function urlEncode(text: string, mode: 'component' | 'full'): string {
  try { return mode === 'component' ? encodeURIComponent(text) : encodeURI(text) }
  catch (cause) { throw new Error('含有無法編碼的孤立代理字元。', { cause }) }
}
export function urlDecode(text: string): string {
  try { return decodeURIComponent(text) }
  catch (cause) { throw new Error('百分比編碼不完整或不是有效的 UTF-8，請檢查 % 後面的內容。', { cause }) }
}

// ---------- Unicode 跳脫 ----------
export type UnicodeFormat = 'u' | 'html-hex' | 'html-dec'

export function unicodeEncode(text: string, format: UnicodeFormat): string {
  return Array.from(text, char => {
    const code = char.codePointAt(0)!
    if (code < 128) return char
    if (format === 'html-hex') return '&#x' + code.toString(16) + ';'
    if (format === 'html-dec') return '&#' + code + ';'
    if (code <= 0xffff) return '\\u' + code.toString(16).padStart(4, '0')
    const offset = code - 0x10000
    return '\\u' + (0xd800 + (offset >> 10)).toString(16) + '\\u' + (0xdc00 + (offset & 0x3ff)).toString(16)
  }).join('')
}
export function unicodeDecode(text: string): string {
  const point = (value: number, raw: string) => value <= 0x10ffff ? String.fromCodePoint(value) : raw
  return text
    .replace(/\\u\{([0-9a-fA-F]{1,6})\}/g, (raw, hex: string) => point(parseInt(hex, 16), raw))
    .replace(/\\u([0-9a-fA-F]{4})/g, (_raw, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#x([0-9a-fA-F]{1,6});/g, (raw, hex: string) => point(parseInt(hex, 16), raw))
    .replace(/&#(\d{1,7});/g, (raw, dec: string) => point(parseInt(dec, 10), raw))
}

// ---------- ASCII ／碼位 ／UTF-8 位元組 ----------
export type Radix = 10 | 16 | 2
export type AsciiUnit = 'codepoint' | 'utf8'

const radixWidth: Record<Radix, number> = { 10: 0, 16: 2, 2: 8 }
const formatNumber = (value: number, radix: Radix) => {
  const text = value.toString(radix)
  const width = radixWidth[radix]
  return radix === 2 ? text.padStart(Math.ceil(text.length / 8) * 8, '0') : text.padStart(width, '0')
}

export function asciiEncode(text: string, radix: Radix, unit: AsciiUnit): string {
  const values = unit === 'utf8' ? Array.from(new TextEncoder().encode(text)) : Array.from(text, char => char.codePointAt(0)!)
  return values.map(value => formatNumber(value, radix)).join(' ')
}
export function asciiDecode(text: string, radix: Radix, unit: AsciiUnit): string {
  const tokens = text.trim().split(/[\s,;]+/).filter(Boolean)
  const prefix = radix === 16 ? /^0x/i : radix === 2 ? /^0b/i : undefined
  const pattern = radix === 16 ? /^[0-9a-f]+$/i : radix === 2 ? /^[01]+$/ : /^\d+$/
  const values = tokens.map(token => {
    const body = prefix ? token.replace(prefix, '') : token
    if (!pattern.test(body)) throw new Error('「' + token + '」不是有效的' + (radix === 16 ? '十六進位' : radix === 2 ? '二進位' : '十進位') + '數字。')
    return parseInt(body, radix)
  })
  if (unit === 'utf8') {
    if (values.some(value => value > 255)) throw new Error('UTF-8 位元組必須介於 0 到 255。')
    try { return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(values)) }
    catch (cause) { throw new Error('這些位元組不是有效的 UTF-8。', { cause }) }
  }
  if (values.some(value => value > 0x10ffff)) throw new Error('碼位不可超過 0x10FFFF。')
  if (values.some(value => value >= 0xd800 && value <= 0xdfff)) throw new Error('碼位不可落在代理區 D800–DFFF。')
  return values.map(value => String.fromCodePoint(value)).join('')
}

const controlNames = [
  'NUL', 'SOH', 'STX', 'ETX', 'EOT', 'ENQ', 'ACK', 'BEL', 'BS', 'TAB', 'LF', 'VT', 'FF', 'CR', 'SO', 'SI',
  'DLE', 'DC1', 'DC2', 'DC3', 'DC4', 'NAK', 'SYN', 'ETB', 'CAN', 'EM', 'SUB', 'ESC', 'FS', 'GS', 'RS', 'US',
]
export interface AsciiRow { dec: number; hex: string; bin: string; name: string; char: string }
export function asciiTable(): AsciiRow[] {
  return Array.from({ length: 128 }, (_, code) => ({
    dec: code,
    hex: code.toString(16).toUpperCase().padStart(2, '0'),
    bin: code.toString(2).padStart(8, '0'),
    name: code < 32 ? controlNames[code] : code === 32 ? 'SP' : code === 127 ? 'DEL' : '',
    char: code > 32 && code < 127 ? String.fromCharCode(code) : '',
  }))
}

// ---------- Base64 ----------
export const encodeCharsets = ['UTF-8', 'ASCII', 'ISO-8859-1'] as const
export const decodeCharsets = ['UTF-8', 'ASCII', 'ISO-8859-1', 'Big5', 'GBK', 'Shift_JIS', 'EUC-KR'] as const
export interface Base64EncodeOptions { charset: string; newline: 'lf' | 'crlf'; perLine: boolean; wrap76: boolean; urlSafe: boolean }
export interface Base64DecodeOptions { charset: string; perLine: boolean }
export const defaultBase64Encode: Base64EncodeOptions = { charset: 'UTF-8', newline: 'lf', perLine: false, wrap76: false, urlSafe: false }
export const defaultBase64Decode: Base64DecodeOptions = { charset: 'UTF-8', perLine: false }

function textToBytes(text: string, charset: string): Uint8Array {
  if (charset === 'UTF-8') return new TextEncoder().encode(text)
  const limit = charset === 'ASCII' ? 127 : 255
  const bytes: number[] = []
  for (const char of text) {
    const code = char.codePointAt(0)!
    if (code > limit) throw new Error('「' + char + '」無法以 ' + charset + ' 表示，請改用 UTF-8。')
    bytes.push(code)
  }
  return Uint8Array.from(bytes)
}
function bytesToText(bytes: Uint8Array, charset: string): string {
  if (charset === 'ASCII' || charset === 'ISO-8859-1') {
    if (charset === 'ASCII' && bytes.some(byte => byte > 127)) throw new Error('資料含有超出 ASCII 的位元組，請改選其他字元集。')
    return Array.from(bytes, byte => String.fromCharCode(byte)).join('')
  }
  try { return new TextDecoder(charset, { fatal: true }).decode(bytes) }
  catch (cause) { throw new Error('資料無法以 ' + charset + ' 解讀，請改選其他字元集。', { cause }) }
}
function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000))
  return btoa(binary)
}
function base64ToBytes(input: string): Uint8Array {
  let body = input.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/')
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(body) || body.replace(/=+$/, '').length % 4 === 1) throw new Error('不是有效的 Base64，請檢查是否有多餘或缺漏的字元。')
  body = body.replace(/=+$/, '')
  body += '='.repeat((4 - (body.length % 4)) % 4)
  return Uint8Array.from(atob(body), char => char.charCodeAt(0))
}

export function base64Encode(text: string, options: Base64EncodeOptions): string {
  const separator = options.newline === 'crlf' ? '\r\n' : '\n'
  const encodeOne = (part: string) => {
    let output = bytesToBase64(textToBytes(part, options.charset))
    if (options.urlSafe) output = output.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    return output
  }
  const lines = text.split(/\r\n|\r|\n/)
  if (options.perLine) return lines.map(encodeOne).join(separator)
  const output = encodeOne(lines.join(separator))
  return options.wrap76 ? (output.match(/.{1,76}/g) ?? []).join(separator) : output
}
export function base64Decode(text: string, options: Base64DecodeOptions): string {
  const decodeOne = (part: string) => bytesToText(base64ToBytes(part), options.charset)
  return options.perLine ? text.split(/\r\n|\r|\n/).map(decodeOne).join('\n') : decodeOne(text)
}
