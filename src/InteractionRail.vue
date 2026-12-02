<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Icon from './Icon.vue'
import VisitorAvatar from './VisitorAvatar.vue'
import LevelBadge from './LevelBadge.vue'
import { sessionName } from './session'
import { json, request } from './request'
import { celebrate } from './feedback'

type Note = { id: string; body: string; authorLevel?: number; visitor: { name: string } }
type Reaction = { favorite: boolean; liked: boolean; rating: number | null }
type Interaction = {
  likes: number; favorites?: number; rating: number | null; ratings: number
  comments: Note[]; own: Reaction | null
}

const props = defineProps<{ characterId?: string; name?: string }>()
const emit = defineEmits<{ changed: [] }>()

const state = ref<Interaction>()
const body = ref('')
const status = ref('')
const busy = ref(false)
const refreshedAt = ref('')
const intervalMs = 12000
let timer: ReturnType<typeof setInterval> | undefined

async function load() {
  if (!props.characterId || busy.value || document.hidden) return
  const id = props.characterId
  try {
    const data = await request<Interaction>('/api/characters/' + id + '/interaction')
    if (id !== props.characterId) return
    state.value = data
    refreshedAt.value = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  } catch (error) {
    if (id === props.characterId) status.value = error instanceof Error ? error.message : '刷新失败'
  }
}

async function react(changes: Partial<Reaction>, event?: MouseEvent) {
  const anchor = event?.currentTarget as HTMLElement | null
  if (!props.characterId || busy.value) return
  const current = state.value?.own ?? { liked: false, favorite: false, rating: null }
  busy.value = true
  status.value = ''
  try {
    await request('/api/characters/' + props.characterId + '/interaction', json('PUT', { ...current, ...changes }))
    await load()
    emit('changed')
    const label = 'liked' in changes
      ? (changes.liked ? '已点赞' : '')
      : 'favorite' in changes ? (changes.favorite ? '已收藏' : '') : (changes.rating ? '已评 5 星' : '')
    if (label) celebrate(anchor, label)
  } catch (error) {
    status.value = error instanceof Error ? error.message : '操作失败'
  } finally { busy.value = false }
}

async function comment(event?: MouseEvent) {
  const anchor = event?.currentTarget as HTMLElement | null
  if (!props.characterId || busy.value || !body.value.trim()) return
  busy.value = true
  status.value = ''
  try {
    const result = await request<{ message: string }>('/api/characters/' + props.characterId + '/interaction/comments', json('POST', { body: body.value.trim() }))
    body.value = ''
    status.value = result.message || '留言已提交，审核后公开'
    await load()
    emit('changed')
    celebrate(anchor, '留言已送出')
  } catch (error) {
    status.value = error instanceof Error ? error.message : '留言失败'
  } finally { busy.value = false }
}

watch(() => props.characterId, () => { state.value = undefined; status.value = ''; void load() })
onMounted(() => {
  void load()
  timer = setInterval(() => { void load() }, intervalMs)
})
onBeforeUnmount(() => { if (timer) clearInterval(timer) })
</script>

<template>
  <aside class="interaction-rail panel" aria-label="实时互动">
    <header class="rail-head">
      <div class="rail-heading"><span class="live-dot" aria-hidden="true"></span><h2>实时互动</h2></div>
      <button type="button" class="icon-btn rail-refresh" title="立即刷新" aria-label="立即刷新" :disabled="busy" @click="load"><Icon name="history" /></button>
    </header>
    <p class="rail-sub">每 {{ intervalMs / 1000 }} 秒自动同步 · {{ refreshedAt || '等待同步' }}</p>

    <template v-if="characterId">
      <a class="rail-target" :href="'/characters/' + characterId">
        <strong>{{ name || '查看角色' }}</strong><Icon name="arrow" />
      </a>

      <div class="rail-actions">
        <button type="button" class="reaction-btn" :class="{ on: state?.own?.liked }" :disabled="busy || !sessionName" :aria-pressed="!!state?.own?.liked" @click="react({ liked: !state?.own?.liked }, $event)">
          <Icon name="like" /><span>{{ state?.likes ?? 0 }}</span><small>点赞</small>
        </button>
        <button type="button" class="reaction-btn" :class="{ on: state?.own?.favorite }" :disabled="busy || !sessionName" :aria-pressed="!!state?.own?.favorite" @click="react({ favorite: !state?.own?.favorite }, $event)">
          <Icon name="bookmark" /><small>收藏</small>
        </button>
        <button type="button" class="reaction-btn" :class="{ on: state?.own?.rating }" :disabled="busy || !sessionName" @click="react({ rating: state?.own?.rating ? null : 5 }, $event)">
          <Icon name="star" /><span>{{ state?.rating === null || state?.rating === undefined ? '—' : state.rating.toFixed(1) }}</span><small>评分</small>
        </button>
      </div>

      <p v-if="status" class="rail-status" role="status">{{ status }} <a v-if="status.includes('答题')" href="/quiz">去答题 →</a></p>

      <form v-if="sessionName" class="rail-comment" @submit.prevent="comment()">
        <label for="rail-comment-input">留个言</label>
        <textarea id="rail-comment-input" v-model.trim="body" maxlength="1000" rows="2" placeholder="说点什么吧，审核后公开" required></textarea>
        <button class="primary" type="submit" :disabled="busy || !body.trim()" @click="comment($event)"><Icon name="chat" /> 发布留言</button>
      </form>
      <p v-else class="rail-gate"><Icon name="lock" /> <a href="/me">登录访客账号</a>后就能点赞、收藏和留言。</p>

      <div class="rail-comments">
        <h3><Icon name="chat" /> 最新留言 <span class="me-count">{{ state?.comments.length ?? 0 }}</span></h3>
        <p v-if="!state?.comments.length" class="muted">还没有公开留言，来抢第一条。</p>
        <article v-for="note in state?.comments ?? []" :key="note.id" class="rail-note">
          <VisitorAvatar :name="note.visitor.name" />
          <div><strong>{{ note.visitor.name }}<LevelBadge :level="note.authorLevel" /></strong><p>{{ note.body }}</p></div>
        </article>
      </div>
    </template>
    <p v-else class="rail-empty">选择一位角色，就能在这里实时互动。</p>
  </aside>
</template>
