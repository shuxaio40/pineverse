import { ref } from 'vue'

/* 轻提示：私信到达、发布成功之类的一过性消息，最多同时显示三条 */
export type ToastKind = 'message' | 'success' | 'info'
export type Toast = {
  id: number
  title: string
  body: string
  avatar?: string
  href?: string
  kind: ToastKind
}

export const toasts = ref<Toast[]>([])
let seq = 0
const timers = new Map<number, number>()

export function pushToast(toast: Omit<Toast, 'id'>, ttl = 7000) {
  const id = ++seq
  toasts.value = [...toasts.value.slice(-2), { ...toast, id }]
  if (ttl > 0) timers.set(id, window.setTimeout(() => dismissToast(id), ttl))
  return id
}

export function dismissToast(id: number) {
  const timer = timers.get(id)
  if (timer) { window.clearTimeout(timer); timers.delete(id) }
  toasts.value = toasts.value.filter(item => item.id !== id)
}
