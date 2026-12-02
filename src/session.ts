import { ref } from 'vue'

/* 全站共用的访客登录状态：未登录时为 null */
export const sessionName = ref<string | null>(null)
export const shareViewingHistory = ref(false)
export const sessionReady = ref(false)
let pending: Promise<string | null> | null = null

export function refreshSession(force = false) {
  if (!force && pending) return pending
  pending = (async () => {
    try {
      const response = await fetch('/api/visitor/me')
      const data = response.ok ? await response.json() as { name: string | null; publicHistory?: boolean } : null
      sessionName.value = data?.name ?? null
      shareViewingHistory.value = data?.publicHistory === true
    } catch {
      sessionName.value = null
      shareViewingHistory.value = false
    } finally {
      sessionReady.value = true
      pending = null
    }
    return sessionName.value
  })()
  return pending
}

export function setSession(name: string | null) {
  if (sessionName.value !== name) shareViewingHistory.value = false
  sessionName.value = name
  sessionReady.value = true
}
