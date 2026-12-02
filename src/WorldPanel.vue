<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import QinglanMap from './QinglanMap.vue'
import MediaPanel from './MediaPanel.vue'
import Icon from './Icon.vue'
import StoryReactions from './StoryReactions.vue'

const props = defineProps<{ admin?: boolean; characterId?: string; characters?: {id: string; name: string}[] }>()
const sections = {
  storyOuter: '表世界', storyInner: '里世界', storyExtra: '番外',
  timeline: '时间线', wiki: '世界观百科', campus: '校园地图',
  birthday: '生日纪念馆', gallery: '作品图库', announcement: '公告', release: '网站更新记录',
}
type Kind = keyof typeof sections
const sectionIcons: Record<Kind, string> = {
  storyOuter: 'sun', storyInner: 'moon', storyExtra: 'sparkles', timeline: 'clock', wiki: 'book',
  campus: 'map', birthday: 'cake', gallery: 'image', announcement: 'bell', release: 'history',
}
type Stats = { likes: number; favorites: number; rating: number | null; ratings: number; comments: number }
type Entry = { id: string; kind: Kind; title: string; body: string; published: boolean; characterId: string | null; createdAt?: string } & Partial<Stats>
type Revision = { id: string; createdAt: string; content: Omit<Entry, 'id'> }
const section = ref<Kind>('storyOuter')
const rows = ref<Entry[]>([])
const history = ref<Revision[]>([])
const draft = ref<Entry>(empty())
const busy = ref(false)
const status = ref('')
/* 故事排序：最新发布（默认）/ 最早发布 */
const sort = ref<'newest' | 'oldest'>('newest')
const entries = computed(() => {
  const list = rows.value.filter(row => row.kind === section.value &&
    (!props.characterId || row.characterId === props.characterId))
  const time = (row: Entry) => new Date(row.createdAt ?? 0).getTime()
  return [...list].sort((a, b) => sort.value === 'newest' ? time(b) - time(a) : time(a) - time(b))
})
const canSort = computed(() => !props.admin && section.value !== 'campus' && section.value !== 'gallery')
const dayLabel = (value?: string) => {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.getFullYear() + ' 年 ' + (date.getMonth() + 1) + ' 月 ' + date.getDate() + ' 日'
}
const endpoint = props.admin ? '/api/admin/world' : '/api/world'

function empty(): Entry {
  return { id: '', kind: section.value, title: '', body: '', published: false, characterId: null }
}
async function get<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options)
  if (!response.ok) throw new Error((await response.json()).message || '无法保存内容')
  return await response.json() as T
}
async function run(action: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  status.value = ''
  try { await action() }
  catch (error) { status.value = error instanceof Error ? error.message : '操作失败' }
  finally { busy.value = false }
}
onMounted(() => run(async () => {
  rows.value = await get<Entry[]>(endpoint)
  /* 从「我的收藏」跳转过来时切到对应分类并滚到那篇故事 */
  const target = new URLSearchParams(location.search).get('entry')
  if (!target) return
  const entry = rows.value.find(row => row.id === target)
  if (!entry) return
  if (entry.kind in sections) section.value = entry.kind
  setTimeout(() => document.getElementById('entry-' + target)?.scrollIntoView({ block: 'start' }), 80)
}))
function select(kind: Kind) {
  section.value = kind
  draft.value = empty()
  history.value = []
  status.value = ''
}
/* 新建条目：清空表单、把光标放到标题上，并明确提示现在是在写一条新内容 */
const titleInput = ref<HTMLInputElement>()
function newEntry() {
  draft.value = empty()
  history.value = []
  status.value = '正在新建一条「' + sections[section.value] + '」条目，写完点下面的按钮保存'
  setTimeout(() => {
    titleInput.value?.focus()
    titleInput.value?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, 40)
}
function edit(entry: Entry) {
  return run(async () => {
    draft.value = { ...entry }
    history.value = await get<Revision[]>(endpoint + '/' + entry.id + '/history')
  })
}
function save() {
  return run(async () => {
    const { id, kind, title, body, published, characterId } = draft.value
    const saved = await get<Entry>(endpoint + (id ? '/' + id : ''), {
      method: id ? 'PUT' : 'POST', body: JSON.stringify({ kind, title, body, published, characterId }), headers: { 'Content-Type': 'application/json' },
    })
    rows.value = [saved, ...rows.value.filter(row => row.id !== saved.id)]
    draft.value = saved
    history.value = await get<Revision[]>(endpoint + '/' + saved.id + '/history')
    status.value = '已保存'
  })
}
function remove(entry?: Entry) {
  const target = entry ?? draft.value
  if (!target.id) return
  if (!window.confirm('删除「' + target.title + '」？这条内容的正文、历史版本、点赞与留言都会一起删掉，无法撤销。')) return
  return run(async () => {
    await fetch('/api/admin/world/' + target.id, { method: 'DELETE' }).then(async response => {
      if (!response.ok) throw new Error((await response.json()).message || '删除失败')
    })
    rows.value = rows.value.filter(row => row.id !== target.id)
    if (draft.value.id === target.id) { draft.value = empty(); history.value = [] }
    status.value = '已删除「' + target.title + '」'
  })
}
</script>

<template>
  <section class="panel world-panel" :aria-label="admin ? '内容管理' : '松界档案'">
    <h2><Icon :name="admin ? 'settings' : 'book'" /> {{ admin ? '内容管理' : '松界档案' }}</h2>
    <div class="toolbar world-tabs">
      <button v-for="(label, kind) in sections" :key="kind" type="button" :disabled="busy"
              :aria-pressed="section === kind" @click="select(kind)"><Icon :name="sectionIcons[kind]" /> {{ label }}</button>
    </div>
    <p v-if="status" role="status">{{ status }}</p>
    <div v-if="canSort" class="toolbar world-sort">
      <span class="world-sort-label"><Icon name="clock" /> 排序</span>
      <button type="button" :aria-pressed="sort === 'newest'" @click="sort = 'newest'">
        <Icon name="down" /> 最新发布
      </button>
      <button type="button" :aria-pressed="sort === 'oldest'" @click="sort = 'oldest'">
        <Icon name="up" /> 最早发布
      </button>
    </div>
    <template v-if="admin">
      <div class="toolbar">
        <button type="button" class="primary" :disabled="busy" @click="newEntry"><Icon name="plus" /> 新建条目</button>
      </div>
      <p v-if="!entries.length" class="feedback">这个分区还没有条目。</p>
      <ul v-else class="edit-list content-list">
        <li v-for="entry in entries" :key="entry.id">
          <button type="button" :disabled="busy" :aria-pressed="draft.id === entry.id" @click="edit(entry)">
            {{ entry.title }}<small>{{ entry.published ? '公开' : '草稿' }}</small>
          </button>
          <button type="button" class="row-delete" :disabled="busy" :title="'删除「' + entry.title + '」'"
                  :aria-label="'删除' + entry.title" @click="remove(entry)"><Icon name="trash" /></button>
        </li>
      </ul>
      <form class="editor" @submit.prevent="save">
        <fieldset :disabled="busy">
          <label>标题<input ref="titleInput" v-model.trim="draft.title" maxlength="120" :placeholder="draft.id ? '' : '给这条新内容起个标题'" required></label>
          <label>正文<textarea v-model="draft.body" maxlength="20000" rows="5"></textarea></label>
          <label>关联角色
            <select v-model="draft.characterId">
              <option :value="null">全站内容</option>
              <option v-for="person in characters" :key="person.id" :value="person.id">{{ person.name }}</option>
            </select>
          </label>
          <label class="check"><input v-model="draft.published" type="checkbox">公开此条目</label>
          <div class="toolbar">
            <button class="primary"><Icon name="upload" /> {{ draft.id ? '保存条目' : '创建条目' }}</button>
            <button v-if="draft.id" type="button" class="danger" :disabled="busy" @click="remove()">
              <Icon name="trash" /> 删除条目
            </button>
          </div>
        </fieldset>
      </form>
      <details v-if="history.length">
        <summary>历史版本（{{ history.length }}）</summary>
        <ul>
          <li v-for="revision in history" :key="revision.id">
            <button type="button" :disabled="busy"
              @click="draft = { ...revision.content, id: draft.id, published: false }">
              载入 {{ new Date(revision.createdAt).toLocaleString() }} 的内容为草稿
            </button>
          </li>
        </ul>
      </details>
    </template>
    <template v-else>
      <QinglanMap v-if="section === 'campus'" />
      <MediaPanel v-if="section === 'gallery'" />
      <p v-if="!entries.length && section !== 'campus' && section !== 'gallery'">暂无公开条目。</p>
      <article v-for="entry in entries" :id="'entry-' + entry.id" :key="entry.id" class="story-entry">
        <h3>{{ entry.title }}</h3>
        <p v-if="dayLabel(entry.createdAt)" class="story-date">
          <Icon name="clock" /> 发布于 <time :datetime="entry.createdAt">{{ dayLabel(entry.createdAt) }}</time>
        </p>
        <p class="biography">{{ entry.body }}</p>
        <StoryReactions v-if="section !== 'campus'" :entry-id="entry.id" :initial="{
          likes: entry.likes ?? 0, favorites: entry.favorites ?? 0,
          rating: entry.rating ?? null, ratings: entry.ratings ?? 0, comments: entry.comments ?? 0 }" />
      </article>
    </template>
  </section>
</template>
