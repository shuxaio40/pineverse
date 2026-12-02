import { ref } from 'vue'
import { request } from './request'
import { sessionName } from './session'

/* 好友备注：在会话、列表和动态里同时显示「备注（原名）」 */
export const remarks = ref<Record<string, string>>({})

export async function loadRemarks() {
  if (!sessionName.value) { remarks.value = {}; return }
  try {
    const rows = await request<{ name: string; remark: string }[]>('/api/visitor/remarks')
    remarks.value = Object.fromEntries(rows.map(row => [row.name, row.remark]))
  } catch { remarks.value = {} }
}

export function displayName(name: string) {
  const note = remarks.value[name]
  return note ? `${note}（${name}）` : name
}

/* 备注改变后调用：本地更新 + 重新拉取，保证各处一致 */
export async function refreshRemarks() { await loadRemarks() }
