/**
 * 所有日期運算都以「牆上時間」進行：把年月日時分秒當成 UTC 欄位，存成毫秒數（wall）。
 * 這樣日期相差、加減只看日曆，不受時區與日光節約影響；只有時間戳與「現在」才需要時區。
 */
export type Zone = 'local' | 'utc'
export type AddUnit = 'year' | 'month' | 'week' | 'day' | 'hour' | 'minute' | 'second'

export const DAY = 86_400_000
const pad = (value: number, width = 2) => String(value).padStart(width, '0')
const weekdays = ['日', '一', '二', '三', '四', '五', '六']

export function parseWall(text: string): number | undefined {
  const match = text.trim().match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?)?$/)
  if (!match) return undefined
  const [year, month, day, hour = 0, minute = 0, second = 0] = match.slice(1, 7).map(part => Number(part ?? 0))
  const milli = match[7] ? Number(match[7].padEnd(3, '0')) : 0
  const wall = Date.UTC(year, month - 1, day, hour, minute, second, milli)
  if (year < 100) return undefined
  const check = new Date(wall)
  const valid = check.getUTCFullYear() === year && check.getUTCMonth() === month - 1 && check.getUTCDate() === day && hour < 24 && minute < 60 && second < 60
  return valid ? wall : undefined
}
export function formatWall(wall: number, milli = false): string {
  const date = new Date(wall)
  return pad(date.getUTCFullYear(), 4) + '-' + pad(date.getUTCMonth() + 1) + '-' + pad(date.getUTCDate()) + ' ' +
    pad(date.getUTCHours()) + ':' + pad(date.getUTCMinutes()) + ':' + pad(date.getUTCSeconds()) + (milli ? '.' + pad(date.getUTCMilliseconds(), 3) : '')
}
export const toInputValue = (wall: number) => formatWall(wall).replace(' ', 'T')
export const weekdayName = (wall: number) => '星期' + weekdays[new Date(wall).getUTCDay()]
export const dateKey = (wall: number) => formatWall(wall).slice(0, 10)

export function epochToWall(epoch: number, zone: Zone): number {
  return zone === 'utc' ? epoch : epoch - new Date(epoch).getTimezoneOffset() * 60_000
}
export function wallToEpoch(wall: number, zone: Zone): number {
  if (zone === 'utc') return wall
  const date = new Date(wall)
  return new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), date.getUTCHours(), date.getUTCMinutes(), date.getUTCSeconds(), date.getUTCMilliseconds()).getTime()
}
export function zoneLabel(zone: Zone, now = new Date()): string {
  if (zone === 'utc') return 'UTC'
  const minutes = -now.getTimezoneOffset()
  const sign = minutes < 0 ? '-' : '+'
  const hours = Math.floor(Math.abs(minutes) / 60)
  const rest = Math.abs(minutes) % 60
  return '本機時區（UTC' + sign + hours + (rest ? ':' + pad(rest) : '') + '）'
}

/** 加減月份；目標月份沒有該日時取月底（1/31 + 1 月 = 2/28 或 2/29）。 */
export function addMonths(wall: number, months: number): number {
  const date = new Date(wall)
  const total = date.getUTCFullYear() * 12 + date.getUTCMonth() + months
  const year = Math.floor(total / 12)
  const month = ((total % 12) + 12) % 12
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  const result = new Date(wall)
  result.setUTCFullYear(year, month, Math.min(date.getUTCDate(), lastDay))
  return result.getTime()
}
const unitMs: Record<Exclude<AddUnit, 'year' | 'month'>, number> = { week: 7 * DAY, day: DAY, hour: 3_600_000, minute: 60_000, second: 1000 }
export function addUnit(wall: number, amount: number, unit: AddUnit): number {
  if (unit === 'year') return addMonths(wall, amount * 12)
  if (unit === 'month') return addMonths(wall, amount)
  return wall + amount * unitMs[unit]
}

export interface Breakdown { years: number; months: number; days: number; hours: number; minutes: number; seconds: number; milliseconds: number }
export interface DiffResult {
  /** B 相對 A：after＝B 較晚、before＝B 較早、same＝相同 */
  direction: 'after' | 'before' | 'same'
  earlier: number
  later: number
  totalMs: number
  breakdown: Breakdown
}
export function diffDates(a: number, b: number, inclusive: boolean): DiffResult {
  const earlier = Math.min(a, b)
  const later = Math.max(a, b) + (inclusive ? DAY : 0)
  const ea = new Date(earlier)
  const la = new Date(later)
  let months = (la.getUTCFullYear() - ea.getUTCFullYear()) * 12 + la.getUTCMonth() - ea.getUTCMonth()
  if (addMonths(earlier, months) > later) months -= 1
  let rest = later - addMonths(earlier, months)
  const days = Math.floor(rest / DAY); rest -= days * DAY
  const hours = Math.floor(rest / 3_600_000); rest -= hours * 3_600_000
  const minutes = Math.floor(rest / 60_000); rest -= minutes * 60_000
  const seconds = Math.floor(rest / 1000)
  return {
    direction: b > a ? 'after' : b < a ? 'before' : 'same', earlier, later, totalMs: later - earlier,
    breakdown: { years: Math.floor(months / 12), months: months % 12, days, hours, minutes, seconds, milliseconds: rest - seconds * 1000 },
  }
}

export function parseHolidays(text: string): { dates: Set<string>; invalid: string[] } {
  const dates = new Set<string>()
  const invalid: string[] = []
  for (const token of text.split(/[\s,;]+/).filter(Boolean)) {
    const wall = parseWall(token)
    if (wall === undefined) invalid.push(token)
    else dates.add(dateKey(wall))
  }
  return { dates, invalid }
}
/** 計算 (起日, 迄日]（含起迄當天時為 [起日, 迄日]）之間的工作日：週一至週五，扣除指定假日。 */
export function countWorkdays(earlier: number, later: number, inclusive: boolean, holidays: Set<string>): { workdays: number; holidaysSkipped: number } {
  const first = Math.floor(earlier / DAY) + (inclusive ? 0 : 1)
  const last = Math.floor(later / DAY) - (inclusive ? 1 : 0)
  let workdays = 0
  let holidaysSkipped = 0
  for (let day = first; day <= last; day++) {
    const weekday = (((day + 4) % 7) + 7) % 7
    if (weekday === 0 || weekday === 6) continue
    if (holidays.has(dateKey(day * DAY))) holidaysSkipped++
    else workdays++
  }
  return { workdays, holidaysSkipped }
}

/** 數值太大視為毫秒，否則為秒。 */
export function timestampUnit(value: number): 'seconds' | 'milliseconds' {
  return Math.abs(value) >= 1e11 ? 'milliseconds' : 'seconds'
}
