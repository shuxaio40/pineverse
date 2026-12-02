import { computed, ref } from 'vue'
import { request, json } from './request'

/* 签到记录改为服务端保存：松果是站内货币，不能只存在浏览器里 */
export type SignState = { days: string[]; streak: number; total: number }
type SignResponse = { days: string[]; streak: number; total: number; signedToday: boolean }
type SignReward = { reward: number; streak: number; total: number; days: string[]; pinecones: number }

const pad = (value: number) => String(value).padStart(2, '0')
export const isoDay = (date: Date) => date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate())
export const todayISO = () => isoDay(new Date())

export const signin = ref<SignState>({ days: [], streak: 0, total: 0 })
export const signedToday = computed(() => signin.value.days.includes(todayISO()))
export const signinLoaded = ref(false)

export async function loadSignin() {
  try {
    const data = await request<SignResponse>('/api/signin')
    signin.value = { days: data.days, streak: data.streak, total: data.total }
  } catch {
    signin.value = { days: [], streak: 0, total: 0 }
  } finally {
    signinLoaded.value = true
  }
}

export function clearSignin() {
  signin.value = { days: [], streak: 0, total: 0 }
  signinLoaded.value = false
}

export async function signToday(): Promise<SignReward | null> {
  const day = todayISO()
  if (signin.value.days.includes(day)) return null
  const data = await request<SignReward>('/api/signin', { method: 'POST' })
  signin.value = { days: data.days, streak: data.streak, total: data.total }
  return data
}

/* 补签：花松果补回本月漏掉的一天 */
export async function makeUpSign(day: string) {
  const data = await request<{ day: string; cost: number; streak: number; total: number; days: string[] }>('/api/signin/makeup',
    json('POST', { day }))
  signin.value = { days: data.days, streak: data.streak, total: data.total }
  return data
}

export function signedOn(day: string) {
  return signin.value.days.includes(day)
}

export const firstSignDay = computed(() => signin.value.days[0] ?? '')

export type MonthStats = { signed: number; missed: number; elapsed: number; total: number; rate: number }

/* 某个月（month 从 0 开始）的签到统计：漏签只统计「加入之后」且「已经过去」的日子 */
export function monthStats(year: number, month: number): MonthStats {
  const total = new Date(year, month + 1, 0).getDate()
  const today = todayISO()
  const first = firstSignDay.value
  let signed = 0
  let missed = 0
  let elapsed = 0
  for (let day = 1; day <= total; day++) {
    const iso = year + '-' + pad(month + 1) + '-' + pad(day)
    /* 已过天数要把今天算进去，不然今天的签到率会超过 100% */
    if (iso <= today) elapsed++
    const passed = iso < today
    if (signedOn(iso)) { signed++; continue }
    if (passed && (!first || iso >= first)) missed++
  }
  return { signed, missed, elapsed, total, rate: elapsed ? Math.round(signed / elapsed * 100) : 0 }
}
