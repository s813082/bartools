export interface Unit { id: string; label: string; factor: number }
export interface UnitCategory { id: string; label: string; base: string; defaultUnit: string; note?: string; units: Unit[] }

const U = (id: string, label: string, factor: number): Unit => ({ id, label, factor })

export const unitCategories: UnitCategory[] = [
  {
    id: 'time', label: '時間', base: '秒', defaultUnit: 'day', note: '月＝30 日、年＝365 日，為近似值；真實日曆請用「日期計算」。',
    units: [
      U('ns', '奈秒', 1e-9), U('us', '微秒', 1e-6), U('ms', '毫秒', 1e-3), U('s', '秒', 1), U('min', '分', 60), U('hour', '時', 3600),
      U('day', '日', 86400), U('week', '週', 604800), U('month', '月（30 日，近似）', 2592000), U('year', '年（365 日，近似）', 31536000),
    ],
  },
  {
    id: 'length', label: '長度', base: '公尺', defaultUnit: 'm',
    units: [
      U('mm', '公釐', 0.001), U('cm', '公分', 0.01), U('m', '公尺', 1), U('km', '公里', 1000),
      U('in', '吋', 0.0254), U('ft', '呎', 0.3048), U('yd', '碼', 0.9144), U('mi', '英里', 1609.344), U('nmi', '海浬', 1852),
    ],
  },
  {
    id: 'weight', label: '重量', base: '公斤', defaultUnit: 'kg', note: '1 台斤＝0.6 公斤，1 台斤＝16 台兩。',
    units: [
      U('mg', '毫克', 1e-6), U('g', '公克', 0.001), U('kg', '公斤', 1), U('t', '公噸', 1000),
      U('tael', '台兩', 0.6 / 16), U('catty', '台斤', 0.6), U('oz', '盎司', 0.028349523125), U('lb', '磅', 0.45359237),
    ],
  },
  {
    id: 'area', label: '面積', base: '平方公尺', defaultUnit: 'sqm', note: '1 坪＝400/121 平方公尺（約 3.3058），1 甲＝9,699.17 平方公尺。',
    units: [
      U('sqcm', '平方公分', 0.0001), U('sqm', '平方公尺', 1), U('ha', '公頃', 10000), U('sqkm', '平方公里', 1e6),
      U('ping', '坪', 400 / 121), U('jia', '甲', 9699.17), U('sqin', '平方吋', 0.00064516), U('sqft', '平方呎', 0.09290304), U('acre', '英畝', 4046.8564224),
    ],
  },
  {
    id: 'volume', label: '體積', base: '公升', defaultUnit: 'l', note: '加侖、夸脫、杯、液盎司為美制。',
    units: [
      U('ml', '毫升', 0.001), U('l', '公升', 1), U('m3', '立方公尺', 1000),
      U('floz', '液盎司（美）', 0.0295735295625), U('cup', '杯（美）', 0.2365882365), U('qt', '夸脫（美）', 0.946352946), U('gal', '加侖（美）', 3.785411784),
      U('cuin', '立方吋', 0.016387064), U('cuft', '立方呎', 28.316846592),
    ],
  },
  {
    id: 'data', label: '資料量', base: '位元組', defaultUnit: 'mb', note: 'KB／MB 以 1000 進位，KiB／MiB 以 1024 進位。',
    units: [
      U('bit', '位元 bit', 1 / 8), U('b', '位元組 B', 1),
      U('kb', 'KB（1000）', 1e3), U('mb', 'MB（1000²）', 1e6), U('gb', 'GB（1000³）', 1e9), U('tb', 'TB（1000⁴）', 1e12), U('pb', 'PB（1000⁵）', 1e15),
      U('kib', 'KiB（1024）', 1024), U('mib', 'MiB（1024²）', 1024 ** 2), U('gib', 'GiB（1024³）', 1024 ** 3), U('tib', 'TiB（1024⁴）', 1024 ** 4), U('pib', 'PiB（1024⁵）', 1024 ** 5),
    ],
  },
]

export function convertUnit(value: number, from: Unit, to: Unit): number {
  return (value * from.factor) / to.factor
}

/** 最多 12 位有效數字，避免浮點誤差（例如 0.1+0.2）。 */
export function roundValue(value: number): number {
  return Number(value.toPrecision(12))
}
/** 供複製使用：不含千分位。 */
export function plainNumber(value: number): string {
  const rounded = roundValue(value)
  if (Number.isInteger(rounded) && Math.abs(rounded) < 1e21) return rounded.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 0 })
  return String(rounded)
}
/** 供顯示使用：含千分位，極大極小值改用科學記號。 */
export function displayNumber(value: number): string {
  const rounded = roundValue(value)
  const size = Math.abs(rounded)
  if (rounded === 0) return '0'
  if (size >= 1e21 || size < 1e-9) return rounded.toExponential().replace('e+', 'e')
  return rounded.toLocaleString('en-US', { maximumSignificantDigits: 12 })
}
export function parseValue(text: string): number | undefined {
  const cleaned = text.replace(/[,\s_]/g, '')
  if (!cleaned) return undefined
  const value = Number(cleaned)
  return Number.isFinite(value) ? value : undefined
}
