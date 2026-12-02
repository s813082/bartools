<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Button from '@/components/ui/Button.vue'
import ToolFeedback from '@/shared/ToolFeedback.vue'
import { copyText, describeError, type ToolError } from '@/shared/feedback'
import { useDraft } from '@/shared/useDraft'
import { displayNumber, plainNumber } from '../unit-convert/units'
import {
  DAY, addUnit, countWorkdays, diffDates, epochToWall, formatWall, parseHolidays, parseWall, timestampUnit, toInputValue, weekdayName, wallToEpoch, zoneLabel,
  type AddUnit, type Zone,
} from './calc'

const now = (zone: Zone) => Math.floor(epochToWall(Date.now(), zone) / 1000) * 1000
const today = (zone: Zone) => Math.floor(now(zone) / DAY) * DAY
const { value: saved } = useDraft('date-calc', 'state')
const initial = {
  zone: 'local' as Zone, a: toInputValue(today('local')), b: toInputValue(today('local') + DAY), inclusive: false, holidays: '',
  base: toInputValue(today('local')), amount: '30', unit: 'day' as AddUnit, sign: 1 as 1 | -1, stamp: '', stampDate: toInputValue(now('local')),
}
const state = ref({ ...initial })
try { state.value = { ...initial, ...JSON.parse(saved.value || '{}') } } catch { /* 使用預設值 */ }
watch(state, current => { saved.value = JSON.stringify(current) }, { deep: true })

const error = ref<ToolError>()
const copied = ref('')
const status = computed(() => copied.value ? '已複製' : '')
async function copy(text: string, id: string) {
  error.value = undefined
  try { await copyText(text); copied.value = id }
  catch (cause) { error.value = describeError('無法複製，請手動選取內容。', cause) }
}
watch(state, () => { copied.value = '' }, { deep: true })
function setNow(key: 'a' | 'b' | 'base' | 'stampDate') { state.value[key] = toInputValue(now(state.value.zone)) }

// 日期相差
const wallA = computed(() => parseWall(state.value.a))
const wallB = computed(() => parseWall(state.value.b))
const diff = computed(() => wallA.value === undefined || wallB.value === undefined ? undefined : diffDates(wallA.value, wallB.value, state.value.inclusive))
const holidays = computed(() => parseHolidays(state.value.holidays))
const work = computed(() => diff.value ? countWorkdays(diff.value.earlier, diff.value.later, state.value.inclusive, holidays.value.dates) : undefined)
const direction = computed(() => ({ after: 'B 比 A 晚', before: 'B 比 A 早', same: 'A 與 B 相同' })[diff.value?.direction ?? 'same'])
const summary = computed(() => {
  const parts = diff.value?.breakdown
  if (!parts) return ''
  const labels: [number, string][] = [[parts.years, '年'], [parts.months, '個月'], [parts.days, '天'], [parts.hours, '小時'], [parts.minutes, '分'], [parts.seconds, '秒']]
  const text = labels.filter(([value]) => value).map(([value, unit]) => value + ' ' + unit).join(' ')
  return text || '0 秒'
})
const diffRows = computed(() => {
  const total = diff.value?.totalMs
  if (total === undefined) return []
  return [['天', DAY], ['週', 7 * DAY], ['小時', 3_600_000], ['分鐘', 60_000], ['秒', 1000], ['毫秒', 1]].map(([label, size]) => ({
    id: 'diff-' + label, label: label as string, shown: displayNumber(total / (size as number)), plain: plainNumber(total / (size as number)),
  }))
})

// 日期加減
const baseWall = computed(() => parseWall(state.value.base))
const amount = computed(() => /^-?\d+$/.test(state.value.amount.trim()) ? Number(state.value.amount) : undefined)
const added = computed(() => baseWall.value === undefined || amount.value === undefined ? undefined : addUnit(baseWall.value, amount.value * state.value.sign, state.value.unit))
const addedText = computed(() => added.value === undefined || Number.isNaN(new Date(added.value).getTime()) ? '' : formatWall(added.value) + '（' + weekdayName(added.value) + '）')

// 時間戳
const stampValue = computed(() => state.value.stamp.trim() === '' ? undefined : Number(state.value.stamp.trim()))
const stampResult = computed(() => {
  const value = stampValue.value
  if (value === undefined || !Number.isFinite(value)) return undefined
  const unit = timestampUnit(value)
  const epoch = unit === 'seconds' ? value * 1000 : value
  const date = new Date(epoch)
  if (Number.isNaN(date.getTime())) return undefined
  return { unit, zoned: formatWall(epochToWall(epoch, state.value.zone), epoch % 1000 !== 0), weekday: weekdayName(epochToWall(epoch, state.value.zone)), utc: date.toISOString() }
})
const stampDateWall = computed(() => parseWall(state.value.stampDate))
const stampFromDate = computed(() => {
  if (stampDateWall.value === undefined) return undefined
  const epoch = wallToEpoch(stampDateWall.value, state.value.zone)
  return { seconds: String(Math.floor(epoch / 1000)), milliseconds: String(epoch) }
})
</script>

<template>
  <section class="tool-body">
    <div class="toolbar">
      <div class="segmented" role="group" aria-label="時區">
        <Button :aria-pressed="state.zone === 'local'" @click="state.zone = 'local'">{{ zoneLabel('local') }}</Button>
        <Button :aria-pressed="state.zone === 'utc'" @click="state.zone = 'utc'">UTC</Button>
      </div>
      <p class="notice">日期相差與加減以日曆時間計算，不受時區與日光節約影響；時區只影響「現在」與時間戳。</p>
    </div>
    <ToolFeedback :error="error" :status="status" />

    <section class="pane">
      <h2 class="pane-head">兩個日期相差多少</h2>
      <div class="pane-body">
        <div class="toolbar">
          <label>日期 A<input v-model="state.a" type="datetime-local" step="1" aria-label="日期 A" /></label><Button @click="setNow('a')">現在</Button>
          <label>日期 B<input v-model="state.b" type="datetime-local" step="1" aria-label="日期 B" /></label><Button @click="setNow('b')">現在</Button>
          <label class="check"><input v-model="state.inclusive" type="checkbox" />含起迄當天（多算 1 天）</label>
        </div>
        <p v-if="!diff" class="notice">請輸入兩個有效的日期時間。</p>
        <template v-else>
          <p class="diff-summary"><span class="plate"><b>{{ direction }}</b></span> 相差 {{ summary }}</p>
          <table class="result-table">
            <thead><tr><th>單位</th><th>合計</th></tr></thead>
            <tbody>
              <tr v-for="row in diffRows" :key="row.id"><th scope="row">{{ row.label }}</th><td><button type="button" class="copy-cell" :aria-label="'複製 ' + row.label + ' ' + row.plain" @click="copy(row.plain, row.id)">{{ row.shown }}</button></td></tr>
              <tr><th scope="row">工作日</th><td><button type="button" class="copy-cell" :aria-label="'複製工作日 ' + work?.workdays" @click="copy(String(work?.workdays), 'work')">{{ work?.workdays }}</button></td></tr>
            </tbody>
          </table>
          <p class="notice">工作日為週一至週五<template v-if="work?.holidaysSkipped">，已另外扣除 {{ work.holidaysSkipped }} 天假日</template>；預設未含國定假日與補班日，可在下方貼入要排除的假日。</p>
        </template>
        <label class="stack">假日（每行或以空白分隔一個日期，如 2026-10-10）<textarea v-model="state.holidays" class="holiday-box" rows="2" aria-label="假日清單" spellcheck="false" /></label>
        <p v-if="holidays.invalid.length" class="notice notice-error" role="alert">無法辨識的日期：{{ holidays.invalid.join('、') }}</p>
      </div>
    </section>

    <section class="pane">
      <h2 class="pane-head">日期加減</h2>
      <div class="pane-body">
        <div class="toolbar">
          <label>起始<input v-model="state.base" type="datetime-local" step="1" aria-label="起始日期" /></label><Button @click="setNow('base')">現在</Button>
          <div class="segmented" role="group" aria-label="加或減">
            <Button :aria-pressed="state.sign === 1" @click="state.sign = 1">加</Button>
            <Button :aria-pressed="state.sign === -1" @click="state.sign = -1">減</Button>
          </div>
          <label>數量<input v-model="state.amount" type="text" inputmode="numeric" aria-label="數量" autocomplete="off" /></label>
          <label>單位<select v-model="state.unit" aria-label="加減單位"><option value="year">年</option><option value="month">月</option><option value="week">週</option><option value="day">日</option><option value="hour">小時</option><option value="minute">分鐘</option><option value="second">秒</option></select></label>
        </div>
        <p v-if="amount === undefined" class="notice">數量請輸入整數，例如 30 或 -7。</p>
        <p v-else-if="addedText" class="diff-summary"><button type="button" class="copy-cell" :aria-label="'複製 ' + addedText" @click="copy(addedText.split('（')[0], 'added')">{{ addedText }}</button></p>
      </div>
    </section>

    <section class="pane">
      <h2 class="pane-head">Unix 時間戳互轉<span>{{ zoneLabel(state.zone) }}</span></h2>
      <div class="pane-body">
        <div class="toolbar">
          <label>時間戳<input v-model="state.stamp" type="text" inputmode="numeric" aria-label="時間戳" placeholder="秒或毫秒，如 1767225600" autocomplete="off" /></label>
          <Button @click="state.stamp = String(Math.floor(Date.now() / 1000))">現在（秒）</Button>
        </div>
        <p v-if="stampResult" class="diff-summary">{{ stampResult.zoned }}（{{ stampResult.weekday }}）　<span class="notice">判定為{{ stampResult.unit === 'seconds' ? '秒' : '毫秒' }}；UTC {{ stampResult.utc }}</span></p>
        <p v-else-if="state.stamp.trim()" class="notice">請輸入數字時間戳。</p>
        <div class="toolbar">
          <label>日期時間<input v-model="state.stampDate" type="datetime-local" step="1" aria-label="轉成時間戳的日期時間" /></label><Button @click="setNow('stampDate')">現在</Button>
        </div>
        <table v-if="stampFromDate" class="result-table">
          <thead><tr><th>單位</th><th>時間戳</th></tr></thead>
          <tbody>
            <tr><th scope="row">秒</th><td><button type="button" class="copy-cell" :aria-label="'複製秒 ' + stampFromDate.seconds" @click="copy(stampFromDate.seconds, 'sec')">{{ stampFromDate.seconds }}</button></td></tr>
            <tr><th scope="row">毫秒</th><td><button type="button" class="copy-cell" :aria-label="'複製毫秒 ' + stampFromDate.milliseconds" @click="copy(stampFromDate.milliseconds, 'milli')">{{ stampFromDate.milliseconds }}</button></td></tr>
          </tbody>
        </table>
        <p v-else class="notice">請輸入有效的日期時間。</p>
      </div>
    </section>
  </section>
</template>
