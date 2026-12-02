import { json, request } from './request'
import { refreshSession, sessionName, shareViewingHistory } from './session'

export type View = { kind: '帖子' | '角色' | '用户'; title: string; href: string; time: number; count: number }

const key = (name: string) => 'pine-viewing-history:' + name

export function loadHistory(name: string): View[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(key(name)) ?? '[]')
    return Array.isArray(data) ? data.filter(row =>
      row && typeof row.title === 'string' && typeof row.href === 'string' &&
      /^\/(?:forum\?post=|characters\/|me\?visitor=)/.test(row.href) &&
      ['帖子', '角色', '用户'].includes(row.kind) && Number.isFinite(row.time) && Number.isFinite(row.count)
    ) : []
  } catch { return [] }
}

export async function recordView(kind: View['kind'], title: string, href: string) {
  const name = sessionName.value ?? await refreshSession()
  if (!name || (kind === '用户' && name === title)) return
  const rows = loadHistory(name)
  const previous = rows.find(row => row.href === href)
  const time = Date.now()
  if (previous && time - previous.time < 30_000) return
  try {
    localStorage.setItem(key(name), JSON.stringify([{ kind, title, href, time, count: (previous?.count ?? 0) + 1 },
      ...rows.filter(row => row.href !== href)].slice(0, 150)))
    if (kind !== '用户') void syncSharedHistory(name)
  } catch { /* 浏览器可能关闭本地存储 */ }
}

export async function syncSharedHistory(name: string) {
  if (!shareViewingHistory.value || sessionName.value !== name) return
  const items = loadHistory(name).flatMap(row => {
    if (row.kind === '角色') return [{ kind: row.kind as string, id: row.href.slice('/characters/'.length) }]
    if (row.kind === '帖子') return [{ kind: row.kind as string, id: row.href.slice('/forum?post='.length) }]
    return []
  }).slice(0, 30)
  await request('/api/visitor/shared-history', json('PUT', { items })).catch(() => {})
}
export function clearHistory(name: string) {
  try { localStorage.removeItem(key(name)); void syncSharedHistory(name) } catch { /* local storage unavailable */ }
}
