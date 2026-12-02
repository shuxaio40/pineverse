<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import Avatar from './Avatar.vue'
import VisitorAvatar from './VisitorAvatar.vue'
import LevelBadge from './LevelBadge.vue'
import CommunityActions from './CommunityActions.vue'
import Icon from './Icon.vue'
import { json, request } from './request'
import { sessionName } from './session'
import { displayName } from './names'
import { celebrate } from './feedback'

type Row = { id?: string; name?: string; summary?: string; level?: number; owner?: { name: string; level?: number }; likes?: number; heat?: number; audience?: string; body?: string; createdAt?: string; actor?: string; target?: string; kind?: string; note?: string }
type SpaceReply = { id: string; body: string; createdAt: string; author: string; authorLevel?: number; mine: boolean; replyTo?: string; imageIds: string[] }
type SpaceNote = {
  id: string; body: string; audience: string; createdAt: string; authorLevel?: number; imageIds: string[]
  likes: number; liked: boolean; replies: SpaceReply[]
}
const props = defineProps<{ mode: 'space'|'creators'|'discover'|'blocks'|'reports'; name?: string }>()
const titles = { space:'我的空间', creators:'创作榜', discover:'发现 · 其他学校', blocks:'黑名单与评论屏蔽', reports:'待审核举报' }
const rows = ref<Row[]>([])
const notes = ref<SpaceNote[]>([])
const status = ref('')
const body = ref('')
const audience = ref('public')
const toForum = ref(false)
const toDiscover = ref(false)
const busy = ref(false)
const likers = ref<Record<string, string[]>>({})
const openLikers = ref('')
const own = computed(() => props.mode === 'space' && props.name === sessionName.value)
const endpoint = computed(() => props.mode === 'reports' ? '/api/admin/reports' : '/api/community/' + props.mode + (props.mode === 'space' ? '/' + encodeURIComponent(props.name ?? '') : ''))
const author = computed(() => props.name ?? '')

async function load() {
  if (!sessionName.value && props.mode !== 'reports') return
  status.value = ''
  try {
    if (props.mode === 'space') {
      notes.value = await request<SpaceNote[]>(endpoint.value)
      if (location.hash.startsWith('#space-')) {
        await nextTick()
        document.getElementById(location.hash.slice(1))?.scrollIntoView()
      }
      return
    }
    rows.value = await request<Row[]>(endpoint.value)
    if (props.mode === 'creators') { likers.value = {}; openLikers.value = '' }
  }
  catch (error) { status.value = error instanceof Error ? error.message : '无法加载' }
}
watch([endpoint, sessionName], load, { immediate: true })
async function change(url: string, init: RequestInit) {
  if (busy.value) return
  busy.value = true
  try { await request(url, init); await load() }
  catch (error) { status.value = error instanceof Error ? error.message : '操作失败' }
  finally { busy.value = false }
}

/* ---------- 空间动态：文字 + 照片 + 表情包，支持点赞、评论、转发 ---------- */
const imageIds = ref<string[]>([])
const imagePreviews = ref<string[]>([])
const fileInput = ref<HTMLInputElement>()
const emojiOpen = ref(false)
const emojis = ['😀', '😂', '🥰', '😍', '🤔', '😭', '😎', '👍', '👏', '🎉', '✨', '❤️', '🌸', '🍀', '🌙', '⭐', '🐶', '🐱', '🍊', '🎮', '📚', '☕', '😴', '🤣', '😳', '🙈', '🍜', '🌧️']
const maxImages = 4
const openReply = ref('')
const replyDrafts = ref<Record<string, string>>({})
/* 正在回复哪一楼的谁：存的是被回复者的用户名 */
const replyTo = ref<Record<string, string>>({})
const replyInputs = ref<Record<string, HTMLInputElement | null>>({})
/* 回复也能带图 / 表情：草稿按动态 id 分开存 */
const replyImages = ref<Record<string, string[]>>({})
const replyPreviews = ref<Record<string, string[]>>({})
const replyEmojiOpen = ref('')
const replyFiles = ref<Record<string, HTMLInputElement | null>>({})
const maxReplyImages = 3
function setReplyFile(noteId: string, el: unknown) {
  replyFiles.value[noteId] = (el as HTMLInputElement | null) ?? null
}
function pickReplyImage(noteId: string) { replyFiles.value[noteId]?.click() }
function addReplyEmoji(note: SpaceNote, emoji: string) {
  replyDrafts.value[note.id] = (replyDrafts.value[note.id] ?? '') + emoji
  setTimeout(() => replyInputs.value[note.id]?.focus(), 20)
}
async function uploadReplyImages(note: SpaceNote, event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  const ids = replyImages.value[note.id] ??= []
  const previews = replyPreviews.value[note.id] ??= []
  for (const file of files) {
    if (ids.length >= maxReplyImages) { status.value = `回复最多带 ${maxReplyImages} 张图`; break }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { status.value = '仅支持 JPG、PNG、WebP 图片'; continue }
    if (file.size > 2 * 1024 * 1024) { status.value = '单张图片不能超过 2MB'; continue }
    try {
      const uploaded = await request<{ id: string }>('/api/forum/image', { method: 'POST', headers: { 'Content-Type': file.type }, body: file })
      ids.push(uploaded.id)
      previews.push(URL.createObjectURL(file))
    } catch (error) { status.value = (error as Error).message }
  }
}
function removeReplyImage(note: SpaceNote, index: number) {
  const previews = replyPreviews.value[note.id] ?? []
  if (previews[index]) URL.revokeObjectURL(previews[index])
  previews.splice(index, 1)
  ;(replyImages.value[note.id] ?? []).splice(index, 1)
}
function setReplyInput(noteId: string, el: unknown) {
  replyInputs.value[noteId] = (el as HTMLInputElement | null) ?? null
}
function targetReply(note: SpaceNote, reply: SpaceReply) {
  replyTo.value[note.id] = reply.author
  openReply.value = note.id
  setTimeout(() => replyInputs.value[note.id]?.focus(), 30)
}
function clearReplyTarget(note: SpaceNote) { delete replyTo.value[note.id] }
/* 自己发的评论自己删 */
async function removeReply(note: SpaceNote, item: SpaceReply) {
  if (!window.confirm('删除这条评论？')) return
  busy.value = true
  try {
    await request('/api/community/space/' + note.id + '/replies/' + item.id, { method: 'DELETE' })
    note.replies = note.replies.filter(row => row.id !== item.id)
  } catch (error) { status.value = error instanceof Error ? error.message : '删除失败' }
  finally { busy.value = false }
}

function pickImage() { fileInput.value?.click() }
function addEmoji(emoji: string) { body.value += emoji }
async function uploadImages(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  for (const file of files) {
    if (imageIds.value.length >= maxImages) { status.value = `最多上传 ${maxImages} 张图片`; break }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { status.value = '仅支持 JPG、PNG、WebP 图片'; continue }
    if (file.size > 2 * 1024 * 1024) { status.value = '单张图片不能超过 2MB'; continue }
    try {
      const uploaded = await request<{ id: string }>('/api/forum/image', {
        method: 'POST', headers: { 'Content-Type': file.type }, body: file,
      })
      imageIds.value.push(uploaded.id)
      imagePreviews.value.push(URL.createObjectURL(file))
    } catch (error) { status.value = (error as Error).message }
  }
}
function removeImage(index: number) {
  const preview = imagePreviews.value[index]
  if (preview) URL.revokeObjectURL(preview)
  imageIds.value.splice(index, 1)
  imagePreviews.value.splice(index, 1)
}
async function publish(event?: MouseEvent) {
  const text = body.value.trim()
  if ((!text && !imageIds.value.length) || busy.value) return
  const anchor = event?.currentTarget as HTMLElement | null
  busy.value = true
  status.value = ''
  try {
    await request('/api/community/space', json('POST', {
      body: text || '[图片]', audience: audience.value, imageIds: imageIds.value,
      toForum: toForum.value, toDiscover: toDiscover.value,
    }))
    body.value = ''
    imagePreviews.value.forEach(preview => URL.revokeObjectURL(preview))
    imageIds.value = []
    imagePreviews.value = []
    emojiOpen.value = false
    const to = [toForum.value ? '校园论坛' : '', toDiscover.value ? '发现' : ''].filter(Boolean).join('和')
    toForum.value = false
    toDiscover.value = false
    status.value = to ? '已发布，并投稿到' + to : '已发布'
    celebrate(anchor, to ? '已发布并投稿到' + to : '动态已发布')
    await load()
  } catch (error) { status.value = error instanceof Error ? error.message : '发布失败' }
  finally { busy.value = false }
}
async function like(note: SpaceNote, event?: MouseEvent) {
  const anchor = event?.currentTarget as HTMLElement | null
  const next = !note.liked
  note.liked = next
  note.likes = Math.max(0, note.likes + (next ? 1 : -1))
  try {
    const saved = await request<{ likes: number; liked: boolean }>('/api/community/space/' + note.id + '/like', json('POST', { like: next }))
    note.likes = saved.likes
    note.liked = saved.liked
    if (saved.liked) celebrate(anchor, '已点赞')
  } catch (error) {
    note.liked = !next
    note.likes = Math.max(0, note.likes + (next ? -1 : 1))
    status.value = error instanceof Error ? error.message : '点赞失败'
  }
}
function toggleReply(id: string) { openReply.value = openReply.value === id ? '' : id }
async function reply(note: SpaceNote) {
  const text = (replyDrafts.value[note.id] ?? '').trim()
  const ids = replyImages.value[note.id] ?? []
  if ((!text && !ids.length) || busy.value) return
  busy.value = true
  try {
    const target = replyTo.value[note.id]
    const saved = await request<SpaceReply>('/api/community/space/' + note.id + '/replies',
      json('POST', { body: text || '[图片]', imageIds: ids, ...(target ? { replyTo: target } : {}) }))
    note.replies.push(saved)
    replyDrafts.value[note.id] = ''
    replyImages.value[note.id] = []
    replyPreviews.value[note.id]?.forEach(preview => URL.revokeObjectURL(preview))
    replyPreviews.value[note.id] = []
    replyEmojiOpen.value = ''
    delete replyTo.value[note.id]
  } catch (error) { status.value = error instanceof Error ? error.message : '评论失败' }
  finally { busy.value = false }
}
async function share(note: SpaceNote, event?: MouseEvent) {
  const anchor = event?.currentTarget as HTMLElement | null
  busy.value = true
  try {
    const post = await request<{ id: string }>('/api/community/space/' + note.id + '/share', json('POST', {}))
    status.value = '已转发到校园论坛'
    celebrate(anchor, '已转发到论坛')
    openReply.value = ''
    setTimeout(() => { location.href = '/forum?post=' + post.id }, 600)
  } catch (error) { status.value = error instanceof Error ? error.message : '转发失败' }
  finally { busy.value = false }
}
async function removeNote(note: SpaceNote) {
  if (!window.confirm('删除这条动态？评论和点赞会一起消失。')) return
  await change('/api/community/space/' + note.id, { method: 'DELETE' })
}
const imageUrl = (id: string) => '/api/forum/image/' + id
function time(value?: string) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const diff = Date.now() - date.getTime()
  if (diff < 60_000) return '刚刚'
  if (diff < 3_600_000) return Math.floor(diff / 60_000) + ' 分钟前'
  if (diff < 86_400_000) return Math.floor(diff / 3_600_000) + ' 小时前'
  return date.toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

/* 创作榜：点小图标直接赞，不用进主页 */
const liking = ref('')
async function likeCreator(row: Row) {
  if (!row.name || liking.value) return
  liking.value = row.name
  const before = row.likes ?? 0
  row.likes = before + 1
  row.heat = (row.heat ?? 0) + 1
  try {
    await request('/api/community/action', json('PUT', { kind: 'like', target: row.name }))
  } catch (error) {
    row.likes = before
    row.heat = Math.max(0, (row.heat ?? 1) - 1)
    status.value = error instanceof Error ? error.message : '点赞失败'
  } finally { liking.value = '' }
}
async function toggleLikers(name: string) {
  if (openLikers.value === name) { openLikers.value = ''; return }
  openLikers.value = name
  if (!likers.value[name]) {
    try { likers.value[name] = await request<string[]>('/api/community/likers?name=' + encodeURIComponent(name)) }
    catch { likers.value[name] = [] }
  }
}
</script>
<template>
  <section v-if="mode === 'space'" class="panel space-panel">
    <h2><Icon name="logo" /> {{ own ? '我的空间' : '空间动态' }}</h2>
    <p v-if="!sessionName"><a href="/me">登录后查看</a></p>

    <form v-if="own" class="space-composer" @submit.prevent="publish()">
      <div class="space-composer-top">
        <VisitorAvatar :name="author" />
        <textarea v-model="body" maxlength="2000" rows="3" placeholder="分享日常、照片或表情包…" aria-label="空间动态内容"></textarea>
      </div>
      <ul v-if="imagePreviews.length" class="space-previews">
        <li v-for="(preview, index) in imagePreviews" :key="preview">
          <img :src="preview" alt="待发布图片">
          <button type="button" title="移除图片" @click="removeImage(index)"><Icon name="trash" /></button>
        </li>
      </ul>
      <div v-if="emojiOpen" class="space-emoji">
        <button v-for="emoji in emojis" :key="emoji" type="button" @click="addEmoji(emoji)">{{ emoji }}</button>
      </div>
      <div class="space-composer-foot">
        <button type="button" class="space-tool" @click="pickImage"><Icon name="image" /> 照片</button>
        <button type="button" class="space-tool" :class="{ on: emojiOpen }" @click="emojiOpen = !emojiOpen"><Icon name="star" /> 表情</button>
        <input ref="fileInput" type="file" accept="image/jpeg,image/png,image/webp" multiple hidden @change="uploadImages">
        <label class="space-forum-check" title="同时把这条动态发到校园论坛">
          <input v-model="toForum" type="checkbox" :disabled="audience === 'private'"> 投稿到校园论坛
        </label>
        <label class="space-forum-check" title="让这条动态出现在「发现」里，给别人看">
          <input v-model="toDiscover" type="checkbox" :disabled="audience === 'private'"> 投稿到发现
        </label>
        <select v-model="audience" aria-label="谁能看">
          <option value="public">所有人可见</option>
          <option value="friends">互关好友</option>
          <option value="private">仅自己</option>
        </select>
        <button class="primary" type="submit" :disabled="busy || (!body.trim() && !imageIds.length)" @click="publish($event)"><Icon name="arrow" /> 发布</button>
      </div>
    </form>

    <p v-if="status" role="status" class="space-status">{{ status }}</p>
    <p v-if="!notes.length" class="muted">暂无内容。</p>
    <ul class="space-list">
      <li v-for="note in notes" :id="'space-' + note.id" :key="note.id" class="space-note">
        <header class="space-note-head">
          <VisitorAvatar :name="author" />
          <div class="space-note-who">
            <strong>{{ displayName(author) }}<LevelBadge :level="note.authorLevel" /></strong>
            <small>{{ time(note.createdAt) }} · {{ ({ private: '仅自己', friends: '好友', public: '公开' })[note.audience] ?? '公开' }}</small>
          </div>
          <button v-if="own" type="button" class="space-del" title="删除这条动态" @click="removeNote(note)"><Icon name="trash" /></button>
        </header>
        <p v-if="note.body" class="space-note-body">{{ note.body }}</p>
        <div v-if="note.imageIds.length" class="space-images" :class="{ single: note.imageIds.length === 1 }">
          <a v-for="id in note.imageIds" :key="id" :href="imageUrl(id)" target="_blank" rel="noreferrer"><img :src="imageUrl(id)" alt="动态配图" loading="lazy"></a>
        </div>
        <div class="space-actions">
          <button type="button" class="space-action" :class="{ on: note.liked }" :aria-pressed="note.liked" @click="like(note, $event)">
            <Icon name="like" /> {{ note.likes || '点赞' }}
          </button>
          <button type="button" class="space-action" :class="{ on: openReply === note.id }" @click="toggleReply(note.id)">
            <Icon name="chat" /> {{ note.replies.length || '评论' }}
          </button>
          <button type="button" class="space-action" :disabled="busy" title="转发到校园论坛" @click="share(note, $event)">
            <Icon name="share" /> 转发
          </button>
        </div>
        <div v-if="openReply === note.id" class="space-replies">
          <p v-for="item in note.replies" :key="item.id" class="space-reply">
            <VisitorAvatar :name="item.author" />
            <span>
              <strong>{{ displayName(item.author) }}<LevelBadge :level="item.authorLevel" /></strong>
              <em v-if="item.replyTo" class="space-reply-to">回复 @{{ displayName(item.replyTo) }}</em>
              {{ item.body }}
              <span v-if="item.imageIds?.length" class="space-reply-images">
                <a v-for="id in item.imageIds" :key="id" :href="imageUrl(id)" target="_blank" rel="noreferrer">
                  <img :src="imageUrl(id)" alt="评论图片" loading="lazy">
                </a>
              </span>
              <small>{{ time(item.createdAt) }}<button type="button" class="space-reply-btn" @click="targetReply(note, item)">回复</button><button v-if="item.mine" type="button" class="space-reply-btn danger" @click="removeReply(note, item)">删除</button></small>
            </span>
          </p>
          <p v-if="!note.replies.length" class="muted">还没有评论，说第一句吧。</p>
          <div v-if="replyTo[note.id]" class="space-reply-target">
            正在回复 <strong>@{{ displayName(replyTo[note.id]) }}</strong>
            <button type="button" aria-label="取消回复这一楼" @click="clearReplyTarget(note)">×</button>
          </div>
          <form class="space-reply-form" @submit.prevent="reply(note)">
            <div class="space-reply-field">
              <div v-if="replyPreviews[note.id]?.length" class="space-reply-previews">
                <span v-for="(preview, index) in replyPreviews[note.id]" :key="preview">
                  <img :src="preview" alt="待发送图片">
                  <button type="button" :aria-label="'移除第 ' + (index + 1) + ' 张图片'" @click="removeReplyImage(note, index)">×</button>
                </span>
              </div>
              <input :ref="el => setReplyInput(note.id, el)" v-model="replyDrafts[note.id]" maxlength="1000"
                     :placeholder="replyTo[note.id] ? '回复 @' + displayName(replyTo[note.id]) + '…' : '评论 ' + displayName(author) + ' 的动态…'"
                     aria-label="评论内容">
              <div v-if="replyEmojiOpen === note.id" class="space-emoji space-reply-emoji">
                <button v-for="emoji in emojis" :key="emoji" type="button" @click="addReplyEmoji(note, emoji)">{{ emoji }}</button>
              </div>
              <div class="space-reply-tools">
                <button type="button" class="space-tool" title="给这条评论配图" @click="pickReplyImage(note.id)"><Icon name="image" /> 图片</button>
                <button type="button" class="space-tool" :class="{ on: replyEmojiOpen === note.id }"
                        title="插一个表情" @click="replyEmojiOpen = replyEmojiOpen === note.id ? '' : note.id"><Icon name="star" /> 表情</button>
                <span class="space-reply-count" :class="{ warn: (replyDrafts[note.id] ?? '').length > 900 }">{{ (replyDrafts[note.id] ?? '').length }}/1000</span>
                <input :ref="el => setReplyFile(note.id, el)" type="file" accept="image/jpeg,image/png,image/webp" multiple hidden
                       @change="uploadReplyImages(note, $event)">
              </div>
            </div>
            <button type="submit" :disabled="busy || (!(replyDrafts[note.id] ?? '').trim() && !(replyImages[note.id]?.length))">发送</button>
          </form>
        </div>
      </li>
    </ul>
  </section>

  <section v-else class="panel">
    <h2><Icon :name="mode === 'creators' ? 'star' : mode === 'blocks' ? 'lock' : 'chat'" /> {{ titles[mode] }}</h2>
    <p v-if="!sessionName && mode !== 'reports'"><a href="/me">登录后查看</a></p>
    <p v-if="status" role="status">{{ status }}</p>
    <p v-if="!rows.length && !status && (sessionName || mode === 'reports')" class="muted">暂无内容。</p>
    <ul v-if="rows.length" class="cards">
      <li v-for="(row,index) in rows" :key="row.id || row.name || index" class="panel">
        <template v-if="mode === 'discover'">
          <a :href="'/characters/' + row.id" class="visitor-list-link"><Avatar :id="row.id" :name="row.name ?? ''" />{{ row.name }}</a>
          <p>{{ row.summary }}</p>
          <a v-if="row.owner" :href="'/me?visitor=' + encodeURIComponent(row.owner.name)" class="visitor-list-link"><VisitorAvatar :name="row.owner.name" />{{ displayName(row.owner.name) }}<LevelBadge :level="row.owner.level" /></a>
          <CommunityActions v-if="row.id" :target="row.id" :kinds="['report-character']" />
        </template>
        <template v-else-if="mode === 'creators'">
          <div class="creator-row">
            <span class="creator-rank" :class="{ top: index < 3 }"><Icon name="star" />{{ index + 1 }}</span>
            <a v-if="row.name" :href="'/me?visitor=' + encodeURIComponent(row.name)" class="creator-identity">
              <span class="creator-avatar"><VisitorAvatar :name="row.name" /><em class="creator-like-badge"><Icon name="like" />{{ row.likes ?? 0 }}</em></span>
              <strong>{{ displayName(row.name ?? '') }}<LevelBadge :level="row.level" /></strong>
            </a>
            <span class="creator-metrics"><span><Icon name="sun" />{{ row.heat ?? 0 }} 热度</span></span>
            <div class="creator-tools">
              <button v-if="row.name && row.name !== sessionName" type="button" class="creator-icon-btn"
                      :disabled="liking === row.name" :title="'给 ' + row.name + ' 点个赞'" @click="likeCreator(row)"><Icon name="like" /> 赞</button>
              <button v-if="row.name && row.name === sessionName" type="button" class="creator-icon-btn" title="看看谁给你点了赞" @click="toggleLikers(row.name!)"><Icon name="users" /> 谁点赞了</button>
            </div>
          </div>
          <div v-if="openLikers === row.name" class="creator-likers">
            <p v-if="!likers[row.name!]?.length" class="muted">还没有人点赞，或者你关闭了公开点赞名单。</p>
            <a v-for="name in likers[row.name!] ?? []" :key="name" :href="'/me?visitor=' + encodeURIComponent(name)" class="visitor-list-link"><VisitorAvatar :name="name" />{{ displayName(name) }}</a>
          </div>
        </template>
        <template v-else-if="mode === 'blocks'">
          <a v-if="row.name" :href="'/me?visitor=' + encodeURIComponent(row.name)" class="visitor-list-link"><Icon :name="row.kind === 'hide' ? 'shield' : 'lock'" /><VisitorAvatar :name="row.name" />{{ displayName(row.name) }}</a>
          <small>{{ row.kind === 'hide' ? '评论已屏蔽' : '黑名单' }}</small>
          <CommunityActions v-if="row.name && row.name !== sessionName" :target="row.name" :kinds="[row.kind === 'hide' ? 'unhide' : 'unblock']" @changed="load" />
        </template>
        <template v-else-if="mode === 'reports'">
          <strong>{{ row.kind }}</strong>
          <p>{{ row.note || '未填写原因' }}</p><small>目标 {{ row.target }}</small>
          <button type="button" :disabled="busy" @click="change('/api/admin/reports/resolve',json('POST',{actor:row.actor,target:row.target,kind:row.kind}))">标记已处理</button>
        </template>
        <template v-else>
          <p style="white-space:pre-wrap">{{ row.body }}</p>
          <small>{{ new Date(row.createdAt ?? '').toLocaleString('zh-CN') }}<template v-if="own"> · {{ ({ private:'仅自己', friends:'好友', public:'已登录用户' })[row.audience ?? ''] }}</template></small>
          <button v-if="own" type="button" :disabled="busy" @click="change('/api/community/space/' + row.id,{method:'DELETE'})">删除</button>
        </template>
      </li>
    </ul>
  </section>
</template>
