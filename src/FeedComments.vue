<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Icon from './Icon.vue'
import VisitorAvatar from './VisitorAvatar.vue'
import LevelBadge from './LevelBadge.vue'
import { displayName } from './names'
import { json, request } from './request'

type Comment = {
  id: string; body: string; createdAt: string; author: string; authorLevel?: number; mine: boolean
  replyTo: string; replyToId: string; imageIds: string[]
}
const props = defineProps<{ source: string; target: string; count: number }>()
const emit = defineEmits<{ (event: 'count', value: number): void }>()

const open = ref(false)
const rows = ref<Comment[]>([])
const loaded = ref(false)
const busy = ref(false)
const status = ref('')
const draft = ref('')
const replyTo = ref<{ id: string; name: string }>()
const emojiOpen = ref(false)
const emojis = ['😀', '😂', '🥰', '😍', '🤔', '😭', '😎', '👍', '👏', '🎉', '✨', '❤️', '🌸', '🍀', '🌙', '⭐', '🐶', '🐱', '🍊', '🎮', '📚', '☕', '😴', '🤣', '😳', '🙈', '🍜', '🌧️']
const imageIds = ref<string[]>([])
const imagePreviews = ref<string[]>([])
const fileInput = ref<HTMLInputElement>()
const inputEl = ref<HTMLInputElement>()
const total = ref(props.count)
const imageUrl = (id: string) => '/api/forum/image/' + id
watch(() => props.count, value => { total.value = value })

function time(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const diff = Date.now() - date.getTime()
  if (diff < 60_000) return '刚刚'
  if (diff < 3_600_000) return Math.floor(diff / 60_000) + ' 分钟前'
  if (diff < 86_400_000) return Math.floor(diff / 3_600_000) + ' 小时前'
  return date.toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

async function load() {
  try { rows.value = await request<Comment[]>('/api/community/feed/comments?source=' + props.source + '&target=' + encodeURIComponent(props.target)) }
  catch (error) { status.value = (error as Error).message }
  finally { loaded.value = true; total.value = rows.value.length }
}
async function toggle() {
  open.value = !open.value
  if (open.value && !loaded.value) await load()
  if (open.value) setTimeout(() => inputEl.value?.focus(), 60)
}
function target(item: Comment) {
  replyTo.value = { id: item.id, name: item.author }
  setTimeout(() => inputEl.value?.focus(), 20)
}
function pickImage() { fileInput.value?.click() }
function addEmoji(emoji: string) { draft.value += emoji; setTimeout(() => inputEl.value?.focus(), 20) }
async function uploadImages(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  for (const file of files) {
    if (imageIds.value.length >= 3) { status.value = '一条评论最多带 3 张图'; break }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { status.value = '仅支持 JPG、PNG、WebP 图片'; continue }
    if (file.size > 2 * 1024 * 1024) { status.value = '单张图片不能超过 2MB'; continue }
    try {
      const uploaded = await request<{ id: string }>('/api/forum/image', { method: 'POST', headers: { 'Content-Type': file.type }, body: file })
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
async function send() {
  const body = draft.value.trim()
  if ((!body && !imageIds.value.length) || busy.value) return
  busy.value = true
  status.value = ''
  try {
    const saved = await request<Comment>('/api/community/feed/comments', json('POST', {
      source: props.source, target: props.target, body: body || '[图片]',
      imageIds: imageIds.value, ...(replyTo.value ? { replyToId: replyTo.value.id } : {}),
    }))
    rows.value.push(saved)
    total.value = rows.value.length
    emit('count', total.value)
    draft.value = ''
    replyTo.value = undefined
    emojiOpen.value = false
    imagePreviews.value.forEach(preview => URL.revokeObjectURL(preview))
    imagePreviews.value = []
    imageIds.value = []
  } catch (error) { status.value = (error as Error).message }
  finally { busy.value = false }
}
async function remove(item: Comment) {
  if (!window.confirm('删除这条评论？')) return
  busy.value = true
  try {
    const result = await request<{ count: number }>('/api/community/feed/comments/' + item.id, { method: 'DELETE' })
    rows.value = rows.value.filter(row => row.id !== item.id && row.replyToId !== item.id)
    total.value = result.count
    emit('count', result.count)
  } catch (error) { status.value = (error as Error).message }
  finally { busy.value = false }
}
const hint = computed(() => replyTo.value ? '回复 @' + displayName(replyTo.value.name) + '…' : '说点什么…')
</script>

<template>
  <section class="feed-comments" :class="{ open }">
    <button type="button" class="feed-comments-toggle" :aria-expanded="open" @click="toggle">
      <Icon name="chat" /> {{ total ? '评论 ' + total : '评论' }}
      <Icon name="down" class="feed-comments-caret" />
    </button>
    <div v-if="open" class="feed-comments-body">
      <p v-if="status" class="feed-comments-status" role="status">{{ status }}</p>
      <p v-if="loaded && !rows.length" class="muted feed-comments-empty">还没有评论，说第一句吧。</p>
      <ul v-if="rows.length" class="feed-comment-list">
        <li v-for="item in rows" :key="item.id" class="feed-comment">
          <VisitorAvatar :name="item.author" />
          <div class="feed-comment-main">
            <p class="feed-comment-head">
              <a :href="'/me?visitor=' + encodeURIComponent(item.author)"><strong>{{ displayName(item.author) }}</strong><LevelBadge :level="item.authorLevel" /></a>
              <em v-if="item.replyTo" class="feed-comment-to">回复 @{{ displayName(item.replyTo) }}</em>
              <small>{{ time(item.createdAt) }}</small>
            </p>
            <p v-if="item.body && item.body !== '[图片]'" class="feed-comment-body">{{ item.body }}</p>
            <div v-if="item.imageIds?.length" class="feed-comment-images">
              <a v-for="id in item.imageIds" :key="id" :href="imageUrl(id)" target="_blank" rel="noreferrer">
                <img :src="imageUrl(id)" alt="评论图片" loading="lazy">
              </a>
            </div>
            <p class="feed-comment-tools">
              <button type="button" class="feed-comment-btn" @click="target(item)"><Icon name="reply" /> 回复</button>
              <button v-if="item.mine" type="button" class="feed-comment-btn danger" @click="remove(item)"><Icon name="trash" /> 删除</button>
            </p>
          </div>
        </li>
      </ul>
      <div v-if="replyTo" class="feed-comment-target">
        正在回复 <strong>@{{ displayName(replyTo.name) }}</strong>
        <button type="button" aria-label="取消回复这一楼" @click="replyTo = undefined">×</button>
      </div>
      <div class="feed-comment-compose">
        <div v-if="imagePreviews.length" class="feed-comment-previews">
          <span v-for="(preview, index) in imagePreviews" :key="preview">
            <img :src="preview" alt="待发送图片">
            <button type="button" :aria-label="'移除第 ' + (index + 1) + ' 张图片'" @click="removeImage(index)">×</button>
          </span>
        </div>
        <div class="feed-comment-field">
          <input ref="inputEl" v-model="draft" maxlength="1000" :placeholder="hint" aria-label="评论内容" @keydown.enter.prevent="send()">
          <div class="feed-comment-actions">
            <button type="button" title="配图" @click="pickImage"><Icon name="image" /></button>
            <button type="button" class="feed-comment-emoji-btn" :class="{ on: emojiOpen }" title="表情" @click="emojiOpen = !emojiOpen"><Icon name="star" /></button>
            <input ref="fileInput" type="file" accept="image/jpeg,image/png,image/webp" multiple hidden @change="uploadImages">
            <button type="button" class="primary feed-comment-send" :disabled="busy || (!draft.trim() && !imageIds.length)" @click="send()">发送</button>
          </div>
        </div>
        <div v-if="emojiOpen" class="feed-comment-emojis">
          <button v-for="emoji in emojis" :key="emoji" type="button" @click="addEmoji(emoji)">{{ emoji }}</button>
        </div>
      </div>
    </div>
  </section>
</template>
