import { describe, expect, it } from 'vitest'
import {
  asciiDecode, asciiEncode, asciiTable, base64Decode, base64Encode, defaultBase64Decode, defaultBase64Encode,
  unicodeDecode, unicodeEncode, urlDecode, urlEncode,
} from '../src/tools/encode/codec'
import { convertUnit, displayNumber, parseValue, plainNumber, roundValue, unitCategories } from '../src/tools/unit-convert/units'
import {
  DAY, addMonths, addUnit, countWorkdays, diffDates, epochToWall, formatWall, parseHolidays, parseWall, timestampUnit, toInputValue, wallToEpoch, weekdayName,
} from '../src/tools/date-calc/calc'

const wall = (text: string) => parseWall(text)!
const unit = (category: string, id: string) => unitCategories.find(item => item.id === category)!.units.find(item => item.id === id)!

describe('URL 編碼', () => {
  it('中文變成固定的百分比編碼，並可還原', () => {
    expect(urlEncode('中文', 'component')).toBe('%E4%B8%AD%E6%96%87')
    expect(urlDecode('%E4%B8%AD%E6%96%87')).toBe('中文')
  })
  it('整段與整個網址的差別在保留 :/?&=', () => {
    expect(urlEncode('https://a.com/路徑?q=甲 乙', 'full')).toBe('https://a.com/%E8%B7%AF%E5%BE%91?q=%E7%94%B2%20%E4%B9%99')
    expect(urlEncode('a/b?c=d', 'component')).toBe('a%2Fb%3Fc%3Dd')
  })
  it('不完整的百分比編碼回報繁中錯誤', () => {
    expect(() => urlDecode('%E4%B8')).toThrow('百分比編碼')
  })
})

describe('Unicode 跳脫', () => {
  it('編碼三種格式，補充平面字元拆成代理對', () => {
    expect(unicodeEncode('中a😀', 'u')).toBe('\\u4e2da\\ud83d\\ude00')
    expect(unicodeEncode('中', 'html-hex')).toBe('&#x4e2d;')
    expect(unicodeEncode('中', 'html-dec')).toBe('&#20013;')
  })
  it('還原 \\uXXXX、\\u{X}、&#x;、&#;', () => {
    expect(unicodeDecode('\\u4e2d\\u6587')).toBe('中文')
    expect(unicodeDecode('\\ud83d\\ude00')).toBe('😀')
    expect(unicodeDecode('\\u{1F600}&#x4e2d;&#25991;')).toBe('😀中文')
    expect(unicodeDecode('保留 \\uZZZZ')).toBe('保留 \\uZZZZ')
  })
})

describe('ASCII ／碼位', () => {
  it('字元轉三種進位', () => {
    expect(asciiEncode('Hi', 10, 'codepoint')).toBe('72 105')
    expect(asciiEncode('Hi', 16, 'codepoint')).toBe('48 69')
    expect(asciiEncode('Hi', 2, 'codepoint')).toBe('01001000 01101001')
  })
  it('UTF-8 位元組顯示與還原', () => {
    expect(asciiEncode('中', 16, 'utf8')).toBe('e4 b8 ad')
    expect(asciiDecode('E4 B8 AD', 16, 'utf8')).toBe('中')
    expect(() => asciiDecode('ff', 16, 'utf8')).toThrow('UTF-8')
  })
  it('碼位還原接受前綴與分隔符，錯誤時指出是哪一個', () => {
    expect(asciiDecode('0x41, 0x42', 16, 'codepoint')).toBe('AB')
    expect(asciiDecode('72 105', 10, 'codepoint')).toBe('Hi')
    expect(asciiDecode('0b01000001', 2, 'codepoint')).toBe('A')
    expect(() => asciiDecode('12 zz', 10, 'codepoint')).toThrow('zz')
  })
  it('對照表 0–127 含控制字元名稱', () => {
    const table = asciiTable()
    expect(table).toHaveLength(128)
    expect(table[10]).toMatchObject({ name: 'LF', hex: '0A' })
    expect(table[65]).toMatchObject({ char: 'A', bin: '01000001' })
    expect(table[127].name).toBe('DEL')
  })
})

describe('Base64', () => {
  it('UTF-8 中文來回', () => {
    expect(base64Encode('中文', defaultBase64Encode)).toBe('5Lit5paH')
    expect(base64Decode('5Lit5paH', defaultBase64Decode)).toBe('中文')
  })
  it('ISO-8859-1／ASCII 字元集，超出範圍時報錯', () => {
    expect(base64Encode('é', { ...defaultBase64Encode, charset: 'ISO-8859-1' })).toBe('6Q==')
    expect(base64Decode('6Q==', { ...defaultBase64Decode, charset: 'ISO-8859-1' })).toBe('é')
    expect(() => base64Encode('中', { ...defaultBase64Encode, charset: 'ASCII' })).toThrow('無法以 ASCII 表示')
  })
  it('解碼 Big5、GBK 的中文', () => {
    expect(base64Decode('pKQ=', { ...defaultBase64Decode, charset: 'Big5' })).toBe('中')
    expect(base64Decode('1tA=', { ...defaultBase64Decode, charset: 'GBK' })).toBe('中')
  })
  it('URL-safe 去掉補位，解碼能接受', () => {
    const latin = { ...defaultBase64Encode, charset: 'ISO-8859-1' }
    expect(base64Encode('ûÿ', latin)).toBe('+/8=')
    expect(base64Encode('ûÿ', { ...latin, urlSafe: true })).toBe('-_8')
    expect(base64Decode('-_8', { ...defaultBase64Decode, charset: 'ISO-8859-1' })).toBe('ûÿ')
  })
  it('逐行編碼、CRLF 與 76 字元分行', () => {
    expect(base64Encode('a\nb', { ...defaultBase64Encode, perLine: true })).toBe('YQ==\nYg==')
    expect(base64Encode('a\nb', { ...defaultBase64Encode, perLine: true, newline: 'crlf' })).toBe('YQ==\r\nYg==')
    const wrapped = base64Encode('a'.repeat(100), { ...defaultBase64Encode, wrap76: true }).split('\n')
    expect(wrapped.map(line => line.length)).toEqual([76, 60])
    expect(base64Decode('YQ==\nYg==', { ...defaultBase64Decode, perLine: true })).toBe('a\nb')
    expect(base64Decode(wrapped.join('\n'), defaultBase64Decode)).toBe('a'.repeat(100))
  })
  it('非法 Base64 回報錯誤', () => {
    expect(() => base64Decode('###', defaultBase64Decode)).toThrow('不是有效的 Base64')
    expect(() => base64Decode('QUJDR', defaultBase64Decode)).toThrow('不是有效的 Base64')
    expect(() => base64Decode('/w==', defaultBase64Decode)).toThrow('UTF-8')
  })
})

describe('單位轉換', () => {
  it('一天的秒、毫秒、小時', () => {
    expect(roundValue(convertUnit(1, unit('time', 'day'), unit('time', 's')))).toBe(86400)
    expect(roundValue(convertUnit(1, unit('time', 'day'), unit('time', 'ms')))).toBe(86400000)
    expect(roundValue(convertUnit(1, unit('time', 'day'), unit('time', 'ns')))).toBe(86400000000000)
    expect(roundValue(convertUnit(1, unit('time', 'year'), unit('time', 'day')))).toBe(365)
  })
  it('台灣常用單位', () => {
    expect(plainNumber(convertUnit(1, unit('area', 'ping'), unit('area', 'sqm')))).toBe('3.30578512397')
    expect(plainNumber(convertUnit(1, unit('weight', 'catty'), unit('weight', 'g')))).toBe('600')
    expect(plainNumber(convertUnit(1, unit('weight', 'catty'), unit('weight', 'tael')))).toBe('16')
    expect(plainNumber(convertUnit(1, unit('area', 'jia'), unit('area', 'ping')))).toBe('2933.998925')
  })
  it('資料量 1000 與 1024 並列', () => {
    expect(plainNumber(convertUnit(1, unit('data', 'gib'), unit('data', 'b')))).toBe('1073741824')
    expect(plainNumber(convertUnit(1, unit('data', 'gib'), unit('data', 'gb')))).toBe('1.073741824')
  })
  it('長度與體積', () => {
    expect(plainNumber(convertUnit(1, unit('length', 'ft'), unit('length', 'in')))).toBe('12')
    expect(plainNumber(convertUnit(1, unit('volume', 'm3'), unit('volume', 'ml')))).toBe('1000000')
  })
  it('12 位有效數字避免浮點雜訊，並處理顯示與輸入', () => {
    expect(roundValue(0.1 + 0.2)).toBe(0.3)
    expect(displayNumber(86400000)).toBe('86,400,000')
    expect(displayNumber(1.5e-12)).toBe('1.5e-12')
    expect(displayNumber(0)).toBe('0')
    expect(plainNumber(86400000)).toBe('86400000')
    expect(parseValue('1,000')).toBe(1000)
    expect(parseValue('1.5e3')).toBe(1500)
    expect(parseValue('abc')).toBeUndefined()
    expect(parseValue('')).toBeUndefined()
  })
})

describe('日期計算', () => {
  it('解析與格式化牆上時間，拒絕不存在的日期', () => {
    expect(formatWall(wall('2026-12-01'))).toBe('2026-12-01 00:00:00')
    expect(formatWall(wall('2026/12/1 8:05:09.5'), true)).toBe('2026-12-01 08:05:09.500')
    expect(toInputValue(wall('2026-12-01T08:05'))).toBe('2026-12-01T08:05:00')
    expect(parseWall('2026-02-30')).toBeUndefined()
    expect(parseWall('2026-12-01 24:00')).toBeUndefined()
    expect(parseWall('hello')).toBeUndefined()
    expect(weekdayName(wall('2026-12-01'))).toBe('星期二')
  })
  it('兩日期相差，含起迄當天多算一天', () => {
    const result = diffDates(wall('2026-12-01'), wall('2026-12-03'), false)
    expect(result.totalMs).toBe(2 * DAY)
    expect(result.direction).toBe('after')
    expect(result.breakdown).toMatchObject({ years: 0, months: 0, days: 2 })
    expect(diffDates(wall('2026-12-01'), wall('2026-12-03'), true).breakdown.days).toBe(3)
    expect(diffDates(wall('2026-12-03'), wall('2026-12-01'), false).direction).toBe('before')
    expect(diffDates(wall('2026-12-01'), wall('2026-12-01'), false).direction).toBe('same')
  })
  it('年月日拆解會處理月底與閏年', () => {
    expect(diffDates(wall('2026-01-31'), wall('2026-03-01'), false).breakdown).toMatchObject({ months: 1, days: 1 })
    expect(diffDates(wall('2024-02-29'), wall('2025-02-28'), false).breakdown).toMatchObject({ years: 1, months: 0, days: 0 })
    expect(diffDates(wall('2026-12-01 08:00'), wall('2026-12-02 06:30:15'), false).breakdown).toMatchObject({ days: 0, hours: 22, minutes: 30, seconds: 15 })
  })
  it('日期加減：月底取月底、年份遇閏日', () => {
    expect(formatWall(addMonths(wall('2026-01-31'), 1))).toBe('2026-02-28 00:00:00')
    expect(formatWall(addMonths(wall('2024-02-29'), 12))).toBe('2025-02-28 00:00:00')
    expect(formatWall(addMonths(wall('2026-01-15'), -2))).toBe('2025-11-15 00:00:00')
    expect(formatWall(addUnit(wall('2026-12-01'), -30, 'day'))).toBe('2026-11-01 00:00:00')
    expect(formatWall(addUnit(wall('2026-12-01'), 2, 'week'))).toBe('2026-12-15 00:00:00')
    expect(formatWall(addUnit(wall('2026-12-01'), 90, 'minute'))).toBe('2026-12-01 01:30:00')
  })
  it('工作日：只排除週六日，可扣除手動貼入的假日', () => {
    const none = new Set<string>()
    const a = wall('2026-12-01')
    const b = wall('2026-12-08')
    expect(countWorkdays(a, b, false, none)).toEqual({ workdays: 5, holidaysSkipped: 0 })
    expect(countWorkdays(a, b + DAY, true, none).workdays).toBe(6)
    const { dates, invalid } = parseHolidays('2026-12-02, 2026/12/05 壞日期')
    expect(invalid).toEqual(['壞日期'])
    expect(countWorkdays(a, b, false, dates)).toEqual({ workdays: 4, holidaysSkipped: 1 })
  })
  it('時間戳：秒與毫秒判斷，本機時區來回', () => {
    expect(timestampUnit(1767225600)).toBe('seconds')
    expect(timestampUnit(1767225600000)).toBe('milliseconds')
    expect(formatWall(epochToWall(1767225600000, 'utc'))).toBe('2026-01-01 00:00:00')
    const epoch = Date.UTC(2026, 5, 15, 12, 30, 45)
    expect(wallToEpoch(epochToWall(epoch, 'local'), 'local')).toBe(epoch)
    expect(wallToEpoch(wall('2026-01-01'), 'utc')).toBe(1767225600000)
  })
})
