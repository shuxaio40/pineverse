import { computed, ref } from 'vue'

export type Notice = {
  id: string; kind: string; title: string; body: string; link: string
  read: boolean; actor: string; createdAt: string
}

export const notices = ref<Notice[]>([])
export const unread = ref(0)
export const unreadMail = ref(0)
export const signedIn = ref(false)
export const loading = ref(false)
export const total = computed(() => unread.value + unreadMail.value)

const icons: Record<string, string> = {
  message: 'chat', 'post-like': 'heart', 'post-reply': 'chat', comment: 'quote', story: 'star', system: 'sparkles',
}
export const noticeIcon = (kind: string) => icons[kind] ?? 'sparkles'

export async function refreshBadge() {
  try {
    const response = await fetch('/api/notifications/unread')
    if (response.status === 401) { signedIn.value = false; unread.value = 0; unreadMail.value = 0; return }
    const data = await response.json() as { unread: number; messages: number }
    signedIn.value = true
    unread.value = data.unread
    unreadMail.value = data.messages
  } catch { /* 离线时静默 */ }
}

export async function loadNotices() {
  loading.value = true
  try {
    const response = await fetch('/api/notifications')
    if (response.status === 401) { signedIn.value = false; notices.value = []; unread.value = 0; return }
    const data = await response.json() as { unread: number; items: Notice[] }
    signedIn.value = true
    notices.value = data.items
    unread.value = data.unread
  } catch { /* 忽略 */ }
  finally { loading.value = false }
}

export async function markRead(ids?: string[]) {
  await fetch('/api/notifications/read', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(ids?.length ? { ids } : {}),
  })
  const now = new Date().toISOString()
  notices.value = notices.value.map(item => (ids?.length && !ids.includes(item.id) ? item : { ...item, read: true }) as Notice)
  if (ids?.length) unread.value = Math.max(0, unread.value - ids.length)
  else unread.value = 0
  void now
}
export function timeAgo(value: string) {
  const diff = (Date.now() - new Date(value).getTime()) / 1000
  if (diff < 60) return '刚刚'
  if (diff < 3600) return Math.floor(diff / 60) + ' 分钟前'
  if (diff < 86400) return Math.floor(diff / 3600) + ' 小时前'
  if (diff < 86400 * 7) return Math.floor(diff / 86400) + ' 天前'
  return new Date(value).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })
}

let timer: number | undefined
/* 顶栏红点：进站先取一次，之后定时轻量轮询（页面隐藏时跳过） */
export function watchNotices(interval = 20000) {
  void refreshBadge()
  if (timer) window.clearInterval(timer)
  timer = window.setInterval(() => {
    if (document.hidden) return
    void refreshBadge()
  }, interval)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void refreshBadge() })
}
