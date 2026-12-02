<script setup lang="ts">
import { ref } from 'vue'
import { json, request } from './request'
import Icon from './Icon.vue'
const props = defineProps<{ target: string; kinds: string[] }>()
const emit = defineEmits<{ changed: [kind: string] }>()
type Action = { kind: string; label: string; icon: string; title: string }
const actions: Record<string, Action> = {
  accept: { kind: 'accept', label: '继续聊天', icon: 'chat', title: '接受对方的私信请求' },
  block: { kind: 'block', label: '加入黑名单', icon: 'lock', title: '双方将无法互发私信' },
  unblock: { kind: 'unblock', label: '解除屏蔽', icon: 'check', title: '恢复互动' },
  like: { kind: 'like', label: '点赞', icon: 'like', title: '给这位用户点赞' },
  hide: { kind: 'hide', label: '隐藏他的评论', icon: 'shield', title: '不再看到对方的评论' },
  unhide: { kind: 'unhide', label: '恢复评论', icon: 'shield', title: '重新显示对方的评论' },
  'report-user': { kind: 'report-user', label: '举报用户', icon: 'flag', title: '向管理员举报这位用户' },
  'report-character': { kind: 'report-character', label: '举报角色', icon: 'flag', title: '向管理员举报这个角色' },
  'report-post': { kind: 'report-post', label: '举报帖子', icon: 'flag', title: '向管理员举报这条帖子' },
  'report-reply': { kind: 'report-reply', label: '举报评论', icon: 'flag', title: '向管理员举报这条评论' },
}
const status = ref('')
const busy = ref(false)
const pending = ref<Action>()
const note = ref('')
function ask(action: Action) {
  status.value = ''
  pending.value = action
  note.value = ''
}
function close() { if (!busy.value) pending.value = undefined }
async function confirm() {
  const action = pending.value
  if (!action || busy.value) return
  if (action.kind.startsWith('report-') && !note.value.trim()) { status.value = '请填写举报原因'; return }
  busy.value = true
  try {
    await request('/api/community/action', json('PUT', { kind: action.kind, target: props.target, note: note.value.slice(0, 500) }))
    status.value = action.kind.startsWith('report-') ? '已提交举报，等待管理员处理' : '已保存'
    emit('changed', action.kind)
    pending.value = undefined
  } catch (error) { status.value = error instanceof Error ? error.message : '操作失败' }
  finally { busy.value = false }
}
</script>
<template>
  <div class="community-actions">
    <div class="toolbar">
      <button v-for="kind in kinds" :key="kind" type="button" class="action-chip" :class="kind" :disabled="busy"
              :title="actions[kind]?.title" @click="actions[kind] && ask(actions[kind])">
        <Icon :name="actions[kind]?.icon ?? 'shield'" /> {{ actions[kind]?.label ?? kind }}
      </button>
      <small v-if="status && !pending" role="status">{{ status }}</small>
    </div>
    <div v-if="pending" class="action-mask" @click.self="close">
      <div class="action-dialog panel" role="dialog" aria-modal="true" :aria-label="pending.label">
        <h3><Icon :name="pending.icon" /> {{ pending.label }}</h3>
        <p v-if="pending.kind === 'block'">加入黑名单后，双方都不能再发送私信，对方主页也无法访问。可以在隐私设置里解除。</p>
        <p v-else-if="pending.kind.startsWith('report-')">请简要说明举报原因，管理员会在后台处理。</p>
        <p v-else>确认执行这个操作？</p>
        <label v-if="pending.kind.startsWith('report-')">
          举报原因
          <textarea v-model="note" rows="3" maxlength="500" placeholder="例如：冒充他人、发布不当内容…"></textarea>
        </label>
        <p v-if="status" class="action-error" role="status">{{ status }}</p>
        <div class="toolbar action-dialog-actions">
          <button type="button" :disabled="busy" @click="close">取消</button>
          <button type="button" class="primary" :disabled="busy" @click="confirm"><Icon name="check" /> 确认</button>
        </div>
      </div>
    </div>
  </div>
</template>
