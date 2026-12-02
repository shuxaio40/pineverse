import { computed, ref } from 'vue'
import { request } from './request'
import { sessionName } from './session'

/* 等级经验、松果余额、答题状态：全站共用的登录用户资产 */
export type LevelInfo = {
  level: number; title: string; exp: number; need: number
  next: number | null; progress: number; toNext: number
}
export type EconomyState = {
  name: string; exp: number; pinecones: number; level: LevelInfo
  examPassed: boolean; examScore: number
  /* 今日经验：每天最多拿 cap 点，remaining 是还剩多少 */
  daily: { exp: number; cap: number; remaining: number }
  sign: { days: string[]; streak: number; total: number; signedToday: boolean }
  price: { signBase: number; makeup: number; rename: number; tip: number; tipDailyPerCharacter: number; tipDailyTotal: number; chargeMin: number; chargeMax: number }
}

export const economy = ref<EconomyState | null>(null)
export const economyReady = ref(false)
export const pinecones = computed(() => economy.value?.pinecones ?? 0)
export const level = computed<LevelInfo | null>(() => economy.value?.level ?? null)
export const examPassed = computed(() => Boolean(economy.value?.examPassed))

export async function loadEconomy() {
  if (!sessionName.value) { economy.value = null; economyReady.value = true; return }
  try {
    economy.value = await request<EconomyState>('/api/economy/me')
  } catch {
    economy.value = null
  } finally {
    economyReady.value = true
  }
}

export function clearEconomy() {
  economy.value = null
  economyReady.value = false
}

/* 服务端只回增量后的数值，这里同步到本地状态 */
export function patchEconomy(patch: { exp?: number; pinecones?: number; level?: LevelInfo }) {
  if (!economy.value) return
  if (typeof patch.exp === 'number') economy.value.exp = patch.exp
  if (typeof patch.pinecones === 'number') economy.value.pinecones = patch.pinecones
  if (patch.level) economy.value.level = patch.level
}

export const levelMarks = [0, 200, 1500, 4500, 10800, 28800]
