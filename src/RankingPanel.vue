<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Icon from './Icon.vue'
import Avatar from './Avatar.vue'
import InteractionRail from './InteractionRail.vue'
import { json, request } from './request'
import { celebrate } from './feedback'

type Row = {
  id: string; name: string; summary: string; category: string; tags: string; alias: string; mine: boolean
  likes: number; favorites: number; comments: number; liked: boolean
  ratings: number; rating: number | null; tips: number; energy: number; heat: number
}
type Payload = { sort: 'heat' | 'rating'; rows: Row[] }

const tipStatus = ref('')
const scope = ref('all')
const sort = ref<'heat' | 'rating'>('heat')
const rows = ref<Row[]>([])
const loading = ref(false)
const error = ref('')
const selectedId = ref('')
const selected = ref<Row>()
const tipping = ref('')
let timer: ReturnType<typeof setInterval> | undefined

async function load(next: 'heat' | 'rating' = sort.value) {
  sort.value = next
  loading.value = true
  error.value = ''
  try {
    const data = await request<Payload>('/api/ranking?scope=' + scope.value + '&sort=' + next + '&limit=30')
    rows.value = data.rows
    if (!rows.value.some(row => row.id === selectedId.value)) selectedId.value = rows.value[0]?.id ?? ''
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : '排行榜加载失败'
    rows.value = []
  } finally { loading.value = false }
}

async function tip(id: string, event?: MouseEvent) {
  const anchor = event?.currentTarget as HTMLElement | null
  tipStatus.value = ''
  if (tipping.value) return
  tipping.value = id
  try {
    await request('/api/economy/tip', json('POST', { characterId: id }))
    await load()
    tipStatus.value = '已投出一颗松果'
    celebrate(anchor, '投出一颗松果')
  } catch (error) { tipStatus.value = error instanceof Error ? error.message : '投果失败' }
  finally { tipping.value = '' }
}
/* 点赞直接在榜单里完成，不跳转角色页 */
async function like(row: Row, event?: MouseEvent) {
  const anchor = event?.currentTarget as HTMLElement | null
  tipStatus.value = ''
  const next = !row.liked
  row.liked = next
  row.likes = Math.max(0, row.likes + (next ? 1 : -1))
  try {
    const saved = await request<{ likes: number; liked: boolean }>('/api/characters/' + row.id + '/like', json('POST', { like: next }))
    row.likes = saved.likes
    row.liked = saved.liked
    if (next) celebrate(anchor, '已点赞')
  } catch (error) {
    row.liked = !next
    row.likes = Math.max(0, row.likes + (next ? -1 : 1))
    tipStatus.value = error instanceof Error ? error.message : '点赞失败'
  }
}

watch(selectedId, id => { selected.value = rows.value.find(row => row.id === id) })
watch(rows, list => { selected.value = list.find(row => row.id === selectedId.value) })
onMounted(() => {
  void load('heat')
  /* 榜单数据每 30 秒静默同步，互动区由右栏每 12 秒同步 */
  timer = setInterval(() => { if (!document.hidden && !loading.value) void load() }, 30000)
})
onBeforeUnmount(() => { if (timer) clearInterval(timer) })

const medal = (index: number) => ['①', '②', '③'][index] ?? ''
</script>

<template>
  <section class="ranking-layout" aria-labelledby="ranking-title">
    <div class="ranking-main-column">
      <header class="panel ranking-head">
        <div class="ranking-title-block">
          <p class="eyebrow">CHARACTER RANKING</p>
          <h2 id="ranking-title"><Icon name="star" /> 角色排行榜</h2>
          <p class="ranking-hint">{{ sort === 'heat' ? '按点赞、收藏、留言、评分人数与投果加权。' : '按平均星级排序，至少一条评分才进榜。' }}</p>
        </div>
        <div class="ranking-controls">
          <label class="ranking-scope">范围 <select v-model="scope" @change="load()"><option value="all">全部角色</option><option value="mine">我的角色</option><option value="other">其他学校</option><option value="school">松界</option></select></label>
          <div class="ranking-switch" role="tablist" aria-label="排名方式">
            <button type="button" role="tab" :aria-selected="sort === 'heat'" :class="{ on: sort === 'heat' }" @click="load('heat')"><Icon name="sparkles" /> 热度榜</button>
            <button type="button" role="tab" :aria-selected="sort === 'rating'" :class="{ on: sort === 'rating' }" @click="load('rating')"><Icon name="star" /> 评分榜</button>
          </div>
        </div>
      </header>

      <p v-if="error" class="ranking-error" role="alert">{{ error }}</p>
      <p v-if="tipStatus" class="ranking-hint" role="status">{{ tipStatus }}</p>
      <p v-if="loading && !rows.length" class="panel ranking-loading">正在统计…</p>

      <ol v-else-if="rows.length" class="ranking-list">
        <li v-for="(row, index) in rows" :key="row.id" class="panel ranking-item" :class="{ selected: selectedId === row.id }"
            @click="event => { if (!(event.target as HTMLElement).closest('a,button')) selectedId = row.id }">
          <span class="ranking-no" :class="{ medal: index < 3 }">{{ index < 3 ? medal(index) : String(index + 1).padStart(2, '0') }}</span>
          <a class="ranking-face" :href="'/characters/' + row.id" :title="'查看 ' + row.name + ' 的完整档案'"><Avatar :name="row.name" :id="row.id" /></a>
          <div class="ranking-main">
            <a :href="'/characters/' + row.id" class="ranking-name">{{ row.name }}<small v-if="row.mine" class="ranking-setting">私设</small></a>
            <p class="ranking-cat"><Icon name="book" />{{ row.category || '松界居民' }}<span v-if="row.alias" class="ranking-alias"> · {{ row.alias }}</span></p>
            <p v-if="row.tags" class="ranking-tags">{{ row.tags.split(/[,、，]/).map(item => item.trim()).filter(Boolean).join(' · ') }}</p>
            <p class="ranking-summary">{{ row.summary || '还没有简介。' }}</p>
          </div>
          <ul class="ranking-meta">
            <li><button type="button" class="ranking-like" :class="{ on: row.liked }" :aria-pressed="row.liked" :title="row.liked ? '取消点赞' : '点赞'" @click="like(row, $event)"><Icon name="like" />{{ row.likes }}</button></li>
            <li><a :href="'/characters/' + row.id + '#support'" title="收藏：去角色页"><Icon name="bookmark" />{{ row.favorites }}</a></li>
            <li><a :href="'/characters/' + row.id + '#comments'" title="留言：去角色页评论"><Icon name="chat" />{{ row.comments }}</a></li>
            <li><button type="button" class="ranking-tip" title="投一颗松果" :disabled="tipping === row.id" @click="tip(row.id, $event)"><Icon name="sun" />{{ row.tips }}</button></li>
          </ul>
          <div class="ranking-score">
            <strong>{{ sort === 'heat' ? row.heat : row.rating?.toFixed(1) ?? '—' }}</strong>
            <span>{{ sort === 'heat' ? '热度' : row.ratings + ' 人评分' }}</span>
          </div>
        </li>
      </ol>
      <p v-else-if="!loading" class="panel ranking-empty">{{ sort === 'rating' ? '还没有角色收到评分，去角色页评一个吧。' : '还没有人互动，去给喜欢的角色点个赞吧。' }}</p>
    </div>

    <div class="ranking-side-column">
      <InteractionRail :character-id="selectedId" :name="selected?.name" @changed="load()" />
    </div>
  </section>
</template>
