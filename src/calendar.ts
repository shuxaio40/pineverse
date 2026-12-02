/* 日历与生日工具：公历节日、农历节日、节气，以及角色生日 */
import solarLunar from 'solarlunar'

export type Birthday = { month: number; day: number }
export type Festival = { name: string; kind: 'solar' | 'lunar' | 'term'; icon: string }

const pad = (value: number) => String(value).padStart(2, '0')
export const isoOf = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

/* 生日存为 MM-DD */
export function parseBirthday(value?: string | null): Birthday | null {
  const match = (value ?? '').trim().match(/^(\d{1,2})\s*[-/.月]\s*(\d{1,2})/)
  if (!match) return null
  const month = Number(match[1])
  const day = Number(match[2])
  if (!month || month > 12 || !day || day > 31) return null
  const probe = new Date(2000, month - 1, day)
  return probe.getMonth() === month - 1 ? { month, day } : null
}

export function formatBirthday(value?: string | null) {
  const date = parseBirthday(value)
  return date ? `${date.month} 月 ${date.day} 日` : ''
}

const signs: [number, number, string][] = [
  [1, 20, '水瓶座'], [2, 19, '双鱼座'], [3, 21, '白羊座'], [4, 20, '金牛座'],
  [5, 21, '双子座'], [6, 22, '巨蟹座'], [7, 23, '狮子座'], [8, 23, '处女座'],
  [9, 23, '天秤座'], [10, 24, '天蝎座'], [11, 23, '射手座'], [12, 22, '摩羯座'],
]
export function zodiacOf(value?: string | null) {
  const date = parseBirthday(value)
  if (!date) return ''
  let name = '摩羯座'
  for (const [month, day, sign] of signs) {
    if (date.month > month || (date.month === month && date.day >= day)) name = sign
  }
  return name
}

/* 距离下一次生日还有几天，今天生日为 0 */
export function daysUntilBirthday(value: string | null | undefined, today = new Date()) {
  const date = parseBirthday(value)
  if (!date) return null
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const build = (year: number) => {
    const target = new Date(year, date.month - 1, date.day)
    return target.getMonth() === date.month - 1 ? target : new Date(year, 2, 1) // 2 月 29 日按 3 月 1 日算
  }
  let target = build(start.getFullYear())
  if (target.getTime() < start.getTime()) target = build(start.getFullYear() + 1)
  return Math.round((target.getTime() - start.getTime()) / 86_400_000)
}

export type LunarDate = { month: number; day: number; leap: boolean; monthName: string; dayName: string; label: string; term: string }
function lunarConvert(year: number, month: number, day: number) {
  const result = solarLunar.solar2lunar(year, month, day)
  return typeof result === 'number' ? null : result
}
export function lunarOf(date: Date): LunarDate {
  const result = lunarConvert(date.getFullYear(), date.getMonth() + 1, date.getDate())
  if (!result) return { month: 0, day: 0, leap: false, monthName: '', dayName: '', label: '', term: '' }
  const monthName = result.monthCn
  return {
    month: result.lMonth, day: result.lDay, leap: result.isLeap,
    monthName, dayName: result.dayCn, label: monthName + result.dayCn, term: result.term,
  }
}

/* 每个节日配一个图案，日历格子里直接显示 */
const solarFestivals: Record<string, { name: string; icon: string }> = {
  '01-01': { name: '元旦', icon: '🎉' },
  '02-14': { name: '情人节', icon: '💐' },
  '03-08': { name: '妇女节', icon: '🌷' },
  '03-12': { name: '植树节', icon: '🌳' },
  '04-01': { name: '愚人节', icon: '🃏' },
  '05-01': { name: '劳动节', icon: '🧰' },
  '05-04': { name: '青年节', icon: '🌟' },
  '05-20': { name: '表白日', icon: '💗' },
  '06-01': { name: '儿童节', icon: '🎈' },
  '06-07': { name: '高考首日', icon: '📚' },
  '09-10': { name: '教师节', icon: '🍎' },
  '10-01': { name: '国庆节', icon: '🇨🇳' },
  '10-31': { name: '万圣夜', icon: '🎃' },
  '11-11': { name: '双十一', icon: '🛍️' },
  '12-24': { name: '平安夜', icon: '🍎' },
  '12-25': { name: '圣诞节', icon: '🎄' },
  '12-31': { name: '跨年夜', icon: '🎆' },
}

const lunarFestivals: Record<string, { name: string; icon: string }> = {
  '1-1': { name: '春节', icon: '🧧' },
  '1-15': { name: '元宵节', icon: '🏮' },
  '2-2': { name: '龙抬头', icon: '🐲' },
  '5-5': { name: '端午节', icon: '🍙' },
  '7-7': { name: '七夕', icon: '🌌' },
  '8-15': { name: '中秋节', icon: '🌕' },
  '9-9': { name: '重阳节', icon: '🌾' },
  '12-8': { name: '腊八节', icon: '🥣' },
}

/* 节气图案：按季节和天气选一个最贴近的 */
const termIcons: [RegExp, string][] = [
  [/立春|雨水|惊蛰|春分|清明|谷雨/, '🌱'],
  [/立夏|小满|芒种|夏至|小暑|大暑/, '🌿'],
  [/立秋|处暑|白露|秋分|寒露|霜降/, '🍁'],
  [/立冬|小雪|大雪|冬至/, '❄️'],
  [/小寒|大寒/, '⛄'],
]
const termIcon = (name: string) => termIcons.find(([pattern]) => pattern.test(name))?.[1] ?? '🌤️'
export const birthdayIcon = '🎂'

export function festivalsOf(date: Date): Festival[] {
  const list: Festival[] = []
  const key = `${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  const solar = solarFestivals[key]
  if (solar) list.push({ ...solar, kind: 'solar' })
  const lunar = lunarOf(date)
  if (lunar.term) list.push({ name: lunar.term, kind: 'term', icon: termIcon(lunar.term) })
  if (!lunar.leap) {
    const festival = lunarFestivals[`${lunar.month}-${lunar.day}`]
    if (festival) list.push({ ...festival, kind: 'lunar' })
    if (lunar.month === 12) {
      const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1)
      const after = lunarOf(next)
      if (after.month === 1 && after.day === 1) list.push({ name: '除夕', kind: 'lunar', icon: '🧨' })
    }
  }
  return list
}
