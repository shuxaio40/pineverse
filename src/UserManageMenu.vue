<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref } from 'vue'
import Icon from './Icon.vue'
import LevelBadge from './LevelBadge.vue'
import { json, request } from './request'

const props = defineProps<{ name: string; level?: number; followsMe?: boolean; blocked?: boolean; historyHidden?: boolean }>()
const emit = defineEmits<{ changed: [kind: string] }>()
const open = ref(false)
const busy = ref(false)
const status = ref('')
const reporting = ref(false)
const note = ref('')
const trigger = ref<HTMLButtonElement>()
const panel = ref<HTMLElement>()
const popStyle = ref<Record<string, string>>({})

const close = () => { open.value = false; reporting.value = false; note.value = '' }

/* 弹层挂在 body 上并按按钮位置定位，避免被卡片或父级 overflow 裁掉 */
async function place() {
  const button = trigger.value
  if (!button) return
  const rect = button.getBoundingClientRect()
  const width = Math.min(326, window.innerWidth - 24)
  popStyle.value = { width: width + 'px', left: '0px', top: '0px' }
  await nextTick()
  const height = panel.value?.offsetHeight ?? 320
  let left = Math.min(rect.left, window.innerWidth - width - 12)
  left = Math.max(12, left)
  let top = rect.bottom + 8
  if (top + height > window.innerHeight - 12) top = Math.max(12, rect.top - height - 8)
  popStyle.value = { width: width + 'px', left: left + 'px', top: top + 'px' }
}
async function toggle() {
  open.value = !open.value
  if (open.value) await place()
  else close()
}
function onDocClick(event: MouseEvent) {
  if (!open.value || busy.value) return
  const target = event.target as Node
  if (panel.value?.contains(target) || trigger.value?.contains(target)) return
  close()
}
function onViewportChange() { if (open.value) void place() }
window.addEventListener('click', onDocClick)
window.addEventListener('resize', onViewportChange)
window.addEventListener('scroll', onViewportChange, true)
onBeforeUnmount(() => {
  window.removeEventListener('click', onDocClick)
  window.removeEventListener('resize', onViewportChange)
  window.removeEventListener('scroll', onViewportChange, true)
})

async function act(kind: string) {
  if (busy.value) return
  if (kind === 'report-user' && !reporting.value) { reporting.value = true; await place(); return }
  if (kind === 'report-user' && !note.value.trim()) { status.value = '请填写举报原因'; return }
  busy.value = true
  status.value = ''
  try {
    await request('/api/community/action', json('PUT', { kind, target: props.name, note: note.value.slice(0, 500) }))
    status.value = kind === 'report-user' ? '已提交举报' : kind === 'unfollow-me' ? '已移除对方的关注' : kind === 'hide-history' ? '已对 TA 隐藏你的足迹' : kind === 'unhide-history' ? '已恢复足迹可见' : kind === 'block' ? '已加入黑名单' : '已解除'
    emit('changed', kind)
    close()
  } catch (error) { status.value = error instanceof Error ? error.message : '操作失败' }
  finally { busy.value = false }
}
</script>

<template>
  <div class="user-manage">
    <button ref="trigger" type="button" class="profile-icon-action" :aria-expanded="open" aria-haspopup="menu"
            title="管理这位访客：举报、黑名单、关注与足迹" @click.stop="toggle">
      <Icon name="settings" />
    </button>
    <Teleport to="body">
      <div v-if="open" ref="panel" class="user-manage-pop" role="menu" :style="popStyle" @click.stop>
        <header><strong>{{ name }}<LevelBadge :level="level" /></strong><small>这些设置只影响你和 TA 之间</small></header>
        <button type="button" role="menuitem" :disabled="busy || historyHidden" @click="act('hide-history')">
          <Icon name="history" /><span><strong>{{ historyHidden ? '已对 TA 隐藏足迹' : '不让 TA 看我足迹' }}</strong><small>对方看不到你的观看记录</small></span>
        </button>
        <button v-if="historyHidden" type="button" role="menuitem" :disabled="busy" @click="act('unhide-history')">
          <Icon name="check" /><span><strong>恢复足迹可见</strong><small>重新允许对方查看</small></span>
        </button>
        <button v-if="followsMe" type="button" role="menuitem" :disabled="busy" @click="act('unfollow-me')">
          <Icon name="user" /><span><strong>让 TA 取消关注我</strong><small>立刻移除对方对你的关注</small></span>
        </button>
        <button type="button" role="menuitem" class="danger" :disabled="busy" @click="act('report-user')">
          <Icon name="flag" /><span><strong>举报用户</strong><small>提交给管理员处理</small></span>
        </button>
        <button type="button" role="menuitem" class="danger" :disabled="busy" @click="act('block')">
          <Icon name="lock" /><span><strong>{{ blocked ? '已在黑名单' : '加入黑名单' }}</strong><small>双方都不能发私信、访问主页</small></span>
        </button>
        <textarea v-if="reporting" v-model="note" rows="3" maxlength="500" placeholder="举报原因，例如：冒充他人、发布不当内容…" />
        <div v-if="reporting" class="user-manage-actions">
          <button type="button" :disabled="busy" @click="reporting = false; note = ''">取消</button>
          <button type="button" class="primary" :disabled="busy" @click="act('report-user')"><Icon name="check" /> 提交举报</button>
        </div>
        <p v-if="status" class="user-manage-status" role="status">{{ status }}</p>
      </div>
    </Teleport>
  </div>
</template>
