<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import Icon from './Icon.vue'
import LevelBadge from './LevelBadge.vue'
import { json, request } from './request'

type Note = { id: string; body: string; createdAt: string; authorLevel?: number; visitor: { name: string } }
type State = {
  likes: number; favorites: number; rating: number | null; ratings: number; pending: number
  comments: Note[]; own: { liked: boolean; favorite: boolean; rating: number | null } | null
}
const props = defineProps<{ entryId: string; initial?: { likes: number; favorites: number; rating: number | null; ratings: number; comments: number } }>()
const state = ref<State>({
  likes: props.initial?.likes ?? 0, favorites: props.initial?.favorites ?? 0,
  rating: props.initial?.rating ?? null, ratings: props.initial?.ratings ?? 0, pending: 0,
  comments: [], own: null,
})
const signedIn = ref(false)
const site = ref({ reactions: true, comments: true })
const body = ref('')
const busy = ref(false)
const status = ref('')
const loaded = ref(false)
const endpoint = '/api/world/' + props.entryId + '/interaction'
const commentEndpoint = '/api/world/' + props.entryId + '/comments'
const rating = computed(() => state.value.rating === null ? '暂无评分' : state.value.rating.toFixed(1) + ' 分')

async function load() {
  const [data, identity, config] = await Promise.all([
    request<State>(endpoint).catch(() => null),
    fetch('/api/visitor/me').then(response => response.ok ? response.json() as Promise<{ name: string | null }> : null).catch(() => null),
    request<typeof site.value>('/api/site').catch(() => site.value),
  ])
  if (data) state.value = data
  signedIn.value = Boolean(identity?.name)
  site.value = config
  loaded.value = true
}
onMounted(load)

function run(task: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  status.value = ''
  void task().catch(error => { status.value = (error as Error).message }).finally(() => { busy.value = false })
}
function react(changes: Partial<{ liked: boolean; favorite: boolean; rating: number | null }>) {
  if (!signedIn.value) { status.value = '先去「我的」登录访客账号，就能点赞、收藏和评分了'; return }
  run(async () => {
    const current = state.value.own ?? { liked: false, favorite: false, rating: null }
    await request(endpoint, json('PUT', { ...current, ...changes }))
    state.value = await request<State>(endpoint)
  })
}
function comment() {
  if (!signedIn.value) { status.value = '先去「我的」登录访客账号，就能留言了'; return }
  run(async () => {
    const result = await request<{ message: string }>(commentEndpoint, json('POST', { body: body.value }))
    body.value = ''
    state.value = await request<State>(endpoint)
    status.value = result.message
  })
}
const when = (value: string) => new Date(value).toLocaleDateString('zh-CN')
</script>

<template>
  <div class="story-react">
    <div class="story-bar">
      <button type="button" class="story-pill" :class="{ on: state.own?.liked }" :disabled="busy || !signedIn"
              :aria-pressed="!!state.own?.liked" :title="state.own?.liked ? '取消点赞' : '给这篇点个赞'"
              @click="react({ liked: !state.own?.liked })">
        <Icon name="like" /><span>{{ state.likes }}</span>
      </button>
      <button type="button" class="story-pill" :class="{ on: state.own?.favorite }" :disabled="busy || !signedIn"
              :aria-pressed="!!state.own?.favorite" :title="state.own?.favorite ? '取消收藏' : '收藏这篇'"
              @click="react({ favorite: !state.own?.favorite })">
        <Icon name="bookmark" /><span>{{ state.favorites }}</span>
      </button>
      <div class="story-stars" role="group" :aria-label="'评分：' + rating">
        <button v-for="n in 5" :key="n" type="button" class="story-star" :class="{ on: (state.own?.rating ?? 0) >= n }"
                :disabled="busy || !signedIn" :title="n + ' 分'" :aria-label="'打 ' + n + ' 分'"
                @click="react({ rating: state.own?.rating === n ? null : n })">
          <Icon name="star" />
        </button>
        <small>{{ rating }}<template v-if="state.ratings"> · {{ state.ratings }} 人</template></small>
      </div>
      <span class="story-count"><Icon name="chat" /> {{ state.comments.length }} 条留言</span>
    </div>

    <p v-if="site.comments && loaded && !signedIn" class="story-empty"><a href="/me">登录访客账号</a>后可以点赞、收藏、评分和留言。</p>

    <form v-else-if="site.comments" class="story-comment-form" @submit.prevent="comment">
      <label>
        <span>写下你对这篇的感受（审核后公开）</span>
        <textarea v-model.trim="body" rows="2" maxlength="1000" required :disabled="busy"
                  :placeholder="signedIn ? '这一段故事让你想到了什么？' : '登录访客账号后就能留言'"></textarea>
      </label>
      <button class="primary" :disabled="busy">提交留言</button>
    </form>

    <p v-if="status" class="feedback" role="status">{{ status }}
      <a v-if="status.includes('答题')" href="/quiz">去答题 →</a>
    </p>

    <ul v-if="state.comments.length" class="story-notes">
      <li v-for="note in state.comments" :key="note.id">
        <strong>{{ note.visitor.name }}<LevelBadge :level="note.authorLevel" /></strong><small>{{ when(note.createdAt) }}</small>
        <p>{{ note.body }}</p>
      </li>
    </ul>
    <p v-else-if="loaded" class="story-empty">还没有公开留言，来做第一个留言的人。</p>
  </div>
</template>
