<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Icon from './Icon.vue'
import Avatar from './Avatar.vue'
import VisitorAvatar from './VisitorAvatar.vue'
import LevelBadge from './LevelBadge.vue'
import { sessionName } from './session'
import { displayName } from './names'
import { request } from './request'
import FeedComments from './FeedComments.vue'

type FeedItem = { key: string; id: string; source: string; title: string; body: string; author: string; authorLevel?: number; href: string; characterId?: string; date: string; commentCount: number }
type SearchResult = {
  users: { name: string; level?: number }[]
  posts: { id: string; title: string; author: { name: string; level?: number } }[]
  characters: { id: string; name: string; summary: string; tags: string }[]
}
const following = ref(false)
const rows = ref<FeedItem[]>([])
const busy = ref(false)
const status = ref('')
const query = ref('')
const result = ref<SearchResult>()
const searching = ref(false)
const searchError = ref('')
let revision = 0
let searchRevision = 0
let touchY: number | undefined

async function refresh() {
  const current = ++revision
  if (!sessionName.value) { rows.value = []; busy.value = false; return }
  busy.value = true
  status.value = ''
  try {
    const data = await request<FeedItem[]>('/api/community/feed?following=' + Number(following.value))
    if (current === revision) rows.value = data
  } catch (error) {
    if (current === revision) status.value = error instanceof Error ? error.message : '刷新失败'
  } finally { if (current === revision) busy.value = false }
}
watch([following, sessionName], () => { rows.value = []; void refresh() }, { immediate: true })

async function search() {
  const term = query.value.trim()
  const current = ++searchRevision
  if (!term || !sessionName.value) { result.value = undefined; return }
  searching.value = true
  searchError.value = ''
  try {
    const data = await request<SearchResult>('/api/visitor/search?q=' + encodeURIComponent(term))
    if (current === searchRevision) result.value = data
  } catch (error) {
    if (current === searchRevision) searchError.value = error instanceof Error ? error.message : '搜索失败'
  } finally { if (current === searchRevision) searching.value = false }
}
watch(query, value => { if (!value.trim()) { result.value = undefined; searchError.value = '' } })
const hasSearch = computed(() => Boolean(query.value.trim()))
const totalResults = computed(() => (result.value?.users.length ?? 0) + (result.value?.posts.length ?? 0) + (result.value?.characters.length ?? 0))

function time(value?: string) {
  if (!value) return '时间未知'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '时间未知'
  const diff = Date.now() - date.getTime()
  if (diff < 60_000) return '刚刚'
  if (diff < 3_600_000) return Math.floor(diff / 60_000) + ' 分钟前'
  if (diff < 86_400_000) return Math.floor(diff / 3_600_000) + ' 小时前'
  if (diff < 172_800_000) return '昨天'
  return date.toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}
function start(event: TouchEvent) { touchY = window.scrollY < 250 ? event.changedTouches[0]?.clientY : undefined }
function end(event: TouchEvent) {
  const endY = event.changedTouches[0]?.clientY
  if (touchY !== undefined && endY !== undefined && endY - touchY > 75 && !busy.value && !hasSearch.value) void refresh()
  touchY = undefined
}
</script>

<template>
  <section class="discover-feed" @touchstart.passive="start" @touchend.passive="end">
    <header class="panel discover-head">
      <div><p class="eyebrow">DISCOVER</p><h1><Icon name="sparkles" /> 发现</h1><p>看看大家最近在松界做了什么，也能在这里搜索。</p></div>
      <div class="discover-tools">
        <form class="discover-search" role="search" @submit.prevent="search">
          <Icon name="search" />
          <input v-model="query" type="search" maxlength="64" placeholder="搜索用户、帖子或角色" aria-label="在发现中搜索">
          <button type="submit" :disabled="!hasSearch || searching || !sessionName"><Icon name="arrow" /> 搜索</button>
        </form>
        <div class="discover-tabs" role="tablist" aria-label="动态范围">
          <button type="button" role="tab" :aria-selected="!following" :class="{ on: !following }" @click="following = false"><Icon name="sparkles" /> 推荐</button>
          <button type="button" role="tab" :aria-selected="following" :class="{ on: following }" @click="following = true"><Icon name="users" /> 关注</button>
        </div>
        <button v-if="sessionName" type="button" class="icon-btn" :disabled="busy" title="刷新动态" aria-label="刷新动态" @click="refresh"><Icon name="history" /></button>
      </div>
    </header>

    <p v-if="!sessionName" class="panel discover-empty"><Icon name="lock" /> <a href="/me">登录访客账号</a>后就能搜索和查看动态。</p>

    <template v-else-if="hasSearch">
      <p v-if="searchError" class="panel discover-empty" role="alert">{{ searchError }}</p>
      <p v-else-if="searching && !result" class="panel discover-empty">正在搜索…</p>
      <template v-else-if="result">
        <p class="discover-result-count">找到 {{ totalResults }} 条结果</p>
        <section v-if="result.characters.length" class="panel discover-result">
          <h2><Icon name="user" /> 角色</h2>
          <ul>
            <li v-for="item in result.characters" :key="item.id">
              <a :href="'/characters/' + item.id"><Avatar :id="item.id" :name="item.name" /><strong>{{ item.name }}</strong><small>{{ item.summary }}</small></a>
            </li>
          </ul>
        </section>
        <section v-if="result.users.length" class="panel discover-result">
          <h2><Icon name="users" /> 用户</h2>
          <ul>
            <li v-for="item in result.users" :key="item.name">
              <a :href="'/me?visitor=' + encodeURIComponent(item.name)"><VisitorAvatar :name="item.name" /><strong>{{ displayName(item.name) }}</strong><LevelBadge :level="item.level" /></a>
            </li>
          </ul>
        </section>
        <section v-if="result.posts.length" class="panel discover-result">
          <h2><Icon name="chat" /> 帖子</h2>
          <ul>
            <li v-for="item in result.posts" :key="item.id">
              <a :href="'/forum?post=' + item.id"><Icon name="logo" /><strong>{{ item.title }}</strong><small>{{ displayName(item.author.name) }}<LevelBadge :level="item.author.level" /></small></a>
            </li>
          </ul>
        </section>
        <p v-if="!totalResults" class="panel discover-empty">没有找到匹配的内容，换个关键词试试。</p>
      </template>
    </template>

    <template v-else>
      <p v-if="status" class="panel discover-empty" role="status">{{ status }}</p>
      <p v-else-if="!rows.length && !busy" class="panel discover-empty">暂无动态，去论坛或角色页留下点什么吧。</p>
      <ul v-else class="discover-list">
        <li v-for="item in rows" :key="item.source + item.id" class="panel discover-card tilt" data-tilt="3">
          <div class="discover-meta">
            <a class="visitor-list-link" :href="'/me?visitor=' + encodeURIComponent(item.author)"><VisitorAvatar :name="item.author" /><strong>{{ displayName(item.author) }}</strong><LevelBadge :level="item.authorLevel" /></a>
            <span class="discover-source"><Icon name="logo" /> {{ item.source }}</span>
            <time :datetime="item.date"><Icon name="clock" /> {{ time(item.date) }}</time>
          </div>
          <a :href="item.href" class="discover-title">
            <Avatar v-if="item.characterId" :name="item.title" :id="item.characterId" />
            <span>{{ item.title }}</span><Icon name="arrow" />
          </a>
          <p class="discover-body">{{ item.body.slice(0, 240) }}</p>
          <FeedComments :source="item.key" :target="item.id" :count="item.commentCount" @count="item.commentCount = $event" />
          <a class="discover-more" :href="item.href">查看原处 <Icon name="arrow" /></a>
        </li>
      </ul>
    </template>
  </section>
</template>
