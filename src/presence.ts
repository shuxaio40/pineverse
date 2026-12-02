import { ref } from 'vue'

/* 在线状态：按最后活跃时间生成中文相对描述 */
export const nowTick = ref(Date.now())
if (typeof window !== 'undefined') setInterval(() => { nowTick.value = Date.now() }, 60_000)

export function lastSeen(value?: string | null) {
  if (!value) return '在线状态未知'
  const time = new Date(value).getTime()
  if (Number.isNaN(time)) return '在线状态未知'
  /* 老数据默认 1970-01-01，视为还没记录过活跃时间 */
  if (time < Date.UTC(2000, 0, 1)) return '最近未上线'
  const minutes = Math.max(0, Math.floor((nowTick.value - time) / 60_000))
  if (minutes < 2) return '在线'
  if (minutes < 60) return `${minutes} 分钟前在线`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} 小时前在线`
  const days = Math.floor(hours / 24)
  if (days === 1) return '昨天在线'
  if (days < 7) return `${days} 天前在线`
  if (days < 30) return `${Math.floor(days / 7)} 周前在线`
  if (days < 365) return `${Math.floor(days / 30)} 个月前在线`
  return `${Math.floor(days / 365)} 年前在线`
}
