<script setup lang="ts">
import { recordView } from './viewing-history'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import PostAudience from './PostAudience.vue'
import VisitorAvatar from './VisitorAvatar.vue'
import LevelBadge from './LevelBadge.vue'
import CommunityActions from './CommunityActions.vue'
import Avatar from './Avatar.vue'
import Icon from './Icon.vue'
import { json, request } from './request'
import { celebrate } from './feedback'

type Reply = { id: string; body: string; createdAt: string; author: string; authorLevel?: number; mine?: boolean; replyTo?: string; imageIds?: string[] }
type Post = {
  id: string; title: string; body: string; board: string; pinned: boolean
  createdAt: string; author: string; authorLevel?: number; replies: number; likes: number; liked: boolean; images: string[]
  visibility: string; character?: { id: string; name: string; summary: string; category: string; species: string; occupation: string }
}
type Detail = Omit<Post, 'replies'> & { replies: Reply[] }
type Board = { key: string; label: string; icon: string }

const allBoards: Board[] = [
  { key: 'hot', label: '热门', icon: 'sparkles' },
  { key: 'essence', label: '精华', icon: 'star' },
  { key: 'penalty', label: '处罚公告', icon: 'shield' },
  { key: 'notice', label: '频道通知', icon: 'chat' },
  { key: 'lost', label: '失物招领', icon: 'search' },
  { key: 'photo', label: '摄影瞬间', icon: 'image' },
  { key: 'memory', label: '校园纪念', icon: 'book' },
  { key: 'confession', label: '心动表白墙', icon: 'heart' },
]
const boardOrder = ref<string[]>([])
const boards = computed(() => {
  const order = boardOrder.value
  return [...allBoards].sort((a, b) => {
    const ai = order.indexOf(a.key)
    const bi = order.indexOf(b.key)
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi)
  })
})
const activeBoard = ref('')
const draggingBoard = ref('')

const posts = ref<Post[]>([])
const me = ref('')
const draft = ref({ title: '', body: '', board: 'hot' })
const visibility = ref('public')
const audience = ref('')
const replyText = ref('')
const replyBox = ref<HTMLTextAreaElement>()
const openId = ref('')
const detail = ref<Detail>()
const status = ref('')
const busy = ref(false)
const query = ref('')
/* 发帖收在论坛卡片底部，点一下展开 */
const composeOpen = ref(false)
/* 发帖配图与表情 */
const imageIds = ref<string[]>([])
const imagePreviews = ref<string[]>([])
const fileInput = ref<HTMLInputElement>()
const emojiOpen = ref(false)
const emojis = ['😀', '😂', '🥰', '😍', '🤔', '😭', '😎', '👍', '👏', '🎉', '✨', '❤️', '🌸', '🍀', '🌙', '⭐', '🐶', '🐱', '🍊', '🎮', '📚', '☕']
const maxImages = 6
/* 楼中楼回复：引用某一楼 + 配图 + 表情 */
const replyTo = ref('')
const replyEmojiOpen = ref(false)
const replyImageIds = ref<string[]>([])
const replyImagePreviews = ref<string[]>([])
const replyFileInput = ref<HTMLInputElement>()
const maxReplyImages = 3
const emojisReply = ['😀', '😂', '🥰', '😍', '🤔', '😭', '😎', '👍', '👏', '🎉', '✨', '❤️', '🌸', '🍀', '🌙', '⭐', '🐶', '🐱', '🍊', '🎮', '📚', '☕']
function addReplyEmoji(emoji: string) { replyText.value += emoji }
function pickReplyImage() { replyFileInput.value?.click() }
async function uploadReplyImages(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  for (const file of files) {
    if (replyImageIds.value.length >= maxReplyImages) { status.value = `回复最多带 ${maxReplyImages} 张图`; break }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { status.value = '仅支持 JPG、PNG、WebP 图片'; continue }
    if (file.size > 2 * 1024 * 1024) { status.value = '单张图片不能超过 2MB'; continue }
    try {
      const uploaded = await request<{ id: string }>('/api/forum/image', { method: 'POST', headers: { 'Content-Type': file.type }, body: file })
      replyImageIds.value.push(uploaded.id)
      replyImagePreviews.value.push(URL.createObjectURL(file))
    } catch (error) { status.value = (error as Error).message }
  }
}
function removeReplyImage(index: number) {
  const preview = replyImagePreviews.value[index]
  if (preview) URL.revokeObjectURL(preview)
  replyImageIds.value.splice(index, 1)
  replyImagePreviews.value.splice(index, 1)
}
function targetReply(author: string) {
  replyTo.value = author
  nextTick(() => replyBox.value?.focus())
}
function clearReplyState() {
  replyText.value = ''
  replyTo.value = ''
  replyEmojiOpen.value = false
  replyImagePreviews.value.forEach(preview => URL.revokeObjectURL(preview))
  replyImagePreviews.value = []
  replyImageIds.value = []
}

function pickImage() { fileInput.value?.click() }
function addEmoji(emoji: string) { draft.value.body += emoji }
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

const boardLabel = (key: string) => allBoards.find(item => item.key === key)?.label ?? '热门'
const filtered = computed(() => {
  const text = query.value.trim().toLowerCase()
  return posts.value.filter(post =>
    (!activeBoard.value || post.board === activeBoard.value) &&
    (!text || (post.title + post.body + post.author).toLowerCase().includes(text)))
})
const counts = computed(() => {
  const map: Record<string, number> = {}
  posts.value.forEach(post => { map[post.board] = (map[post.board] ?? 0) + 1 })
  return map
})
function time(value: string) {
  return new Date(value).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}
function excerpt(body: string) { return body.length > 110 ? body.slice(0, 110) + '…' : body }

async function load() {
  const [list, account] = await Promise.all([
    request<Post[]>('/api/forum'),
    request<{ name: string | null }>('/api/visitor/me'),
  ])
  posts.value = list
  me.value = account.name ?? ''
}
async function run(task: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  status.value = ''
  try { await task() }
  catch (error) { status.value = (error as Error).message }
  finally { busy.value = false }
}
function publish(event?: MouseEvent) {
  const body = draft.value.body.trim() || (imageIds.value.length ? '[图片]' : '')
  if (!body) { status.value = '写点什么再发吧'; return }
  const title = (draft.value.title.trim() || body.split('\n')[0].replace(/\s+/g, ' ')).slice(0, 60)
  const anchor = event?.currentTarget as HTMLElement | null
  run(async () => {
    await request('/api/forum', json('POST', {
      title, body, board: draft.value.board, visibility: visibility.value,
      imageIds: imageIds.value,
      ...(['only', 'except'].includes(visibility.value) ? { audience: audience.value } : {}),
    }))
    draft.value = { title: '', body: '', board: draft.value.board }
    imagePreviews.value.forEach(preview => URL.revokeObjectURL(preview))
    imageIds.value = []
    imagePreviews.value = []
    emojiOpen.value = false
    status.value = '帖子已发布'
    composeOpen.value = false
    celebrate(anchor, '帖子已发布')
    activeBoard.value = draft.value.board
    await load()
  })
}
function toggle(post: Post) {
  if (openId.value === post.id) { openId.value = ''; detail.value = undefined; return }
  openId.value = post.id
  detail.value = undefined
  void run(async () => { detail.value = await request<Detail>('/api/forum/' + post.id) })
}
function sendReply(event?: MouseEvent) {
  const anchor = event?.currentTarget as HTMLElement | null
  const body = replyText.value.trim()
  if ((!body && !replyImageIds.value.length) || !openId.value) return
  const id = openId.value
  const to = replyTo.value
  run(async () => {
    await request('/api/forum/' + id + '/replies', json('POST', {
      body: body || '[图片]', imageIds: replyImageIds.value, ...(to ? { replyTo: to } : {}),
    }))
    clearReplyState()
    detail.value = await request<Detail>('/api/forum/' + id)
    await load()
    celebrate(anchor, to ? '已回复 @' + to : '回复已发送')
  })
}
function removePost(post: Post) {
  if (!window.confirm('删除这条帖子？回复也会一起删除。')) return
  run(async () => {
    await request('/api/forum/' + post.id, { method: 'DELETE' })
    if (openId.value === post.id) { openId.value = ''; detail.value = undefined }
    status.value = '帖子已删除'
    await load()
  })
}
function removeReply(reply: Reply) {
  if (!window.confirm('删除这条回复？')) return
  const id = openId.value
  run(async () => {
    await request('/api/forum/' + id + '/replies/' + reply.id, { method: 'DELETE' })
    detail.value = await request<Detail>('/api/forum/' + id)
    await load()
  })
}
/* 点赞：先乐观更新，再以服务端结果为准 */
function toggleLike(post: Post, event?: MouseEvent) {
  if (!me.value) { status.value = '登录访客账号后才能点赞'; return }
  post.liked = !post.liked
  post.likes = Math.max(0, post.likes + (post.liked ? 1 : -1))
  const liked = post.liked
  if (openId.value === post.id && detail.value) {
    detail.value.liked = post.liked
    detail.value.likes = post.likes
  }
  if (liked) celebrate(event?.currentTarget as HTMLElement | null, '已点赞')
  if (busy.value) return
  busy.value = true
  void request<{ likes: number; liked: boolean }>('/api/forum/' + post.id + '/like', json('POST', { like: post.liked }))
    .then(result => { post.likes = result.likes; post.liked = result.liked })
    .catch((error: Error) => { status.value = error.message })
    .finally(() => { busy.value = false })
}

function dropBoard(target: string) {
  const source = draggingBoard.value
  if (!source || source === target) return
  const keys = boards.value.map(item => item.key)
  const from = keys.indexOf(source)
  const to = keys.indexOf(target)
  keys.splice(from, 1)
  keys.splice(to, 0, source)
  boardOrder.value = keys
  localStorage.setItem('pine-forum-boards', JSON.stringify(keys))
  draggingBoard.value = ''
}
function dragStart(event: DragEvent, key: string) {
  draggingBoard.value = key
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', key)
  }
}
const imageUrl = (id: string) => '/api/forum/image/' + id

onMounted(() => {
  try {
    const saved = JSON.parse(localStorage.getItem('pine-forum-boards') || '[]') as string[]
    boardOrder.value = saved.filter(key => allBoards.some(board => board.key === key))
  } catch { boardOrder.value = [] }
  const target = new URLSearchParams(location.search).get('post')
  if (target) openId.value = target
  void load().then(() => {
    if (target) void run(async () => { detail.value = await request<Detail>('/api/forum/' + target) }).catch(() => {})
  })
})
watch(detail, post => { if (post) void recordView('帖子', post.title, '/forum?post=' + encodeURIComponent(post.id)) })
</script>

<template>
  <div class="forum-grid">

    <section class="panel forum-list" aria-label="帖子列表">
      <div class="section-heading">
        <h2><Icon name="chat" /> 校友论坛</h2>
        <label class="search"><span><Icon name="search" /> 搜索帖子</span><input v-model="query" type="search" placeholder="标题、内容或作者"></label>
      </div>
      <p class="forum-board-hint"><Icon name="sparkles" /> 拖动板块可调整顺序，顺序会保存在本机。</p>
      <nav class="forum-boards" aria-label="论坛板块">
        <button type="button" :class="{ on: !activeBoard }" @click="activeBoard = ''">全部 <span>{{ posts.length }}</span></button>
        <div v-for="board in boards" :key="board.key" class="forum-board-item" role="button" tabindex="0"
                :class="{ on: activeBoard === board.key, dragging: draggingBoard === board.key }" draggable="true"
                @dragstart="dragStart($event, board.key)" @dragend="draggingBoard = ''"
                @dragover.prevent @drop.prevent="dropBoard(board.key)"
                @click="activeBoard = board.key" @keydown.enter.prevent="activeBoard = board.key" @keydown.space.prevent="activeBoard = board.key">
          <Icon :name="board.icon" /> {{ board.label }} <span>{{ counts[board.key] ?? 0 }}</span>
        </div>
      </nav>
      <p v-if="!filtered.length" class="forum-empty">{{ query ? '没有匹配的帖子。' : '这个板块还没有帖子，来发第一条吧。' }}</p>
      <ul v-else class="forum-posts">
        <li v-for="post in filtered" :key="post.id" class="forum-post" :class="{ open: openId === post.id, pinned: post.pinned }">
          <div class="forum-post-head">
            <button type="button" class="forum-title" :aria-expanded="openId === post.id" @click="toggle(post)">
              <span v-if="post.pinned" class="forum-pin-tag"><Icon name="pin" /> 置顶</span>
              <Icon name="chat" /> {{ post.title }}
            </button>
            <div class="forum-meta">
              <span class="forum-board-tag">{{ boardLabel(post.board) }}</span>
              <a class="visitor-list-link" :href="'/me?visitor=' + encodeURIComponent(post.author)"><VisitorAvatar :name="post.author" />{{ post.author }}<LevelBadge :level="post.authorLevel" /></a><span>{{ time(post.createdAt) }}</span>
              <span><Icon name="chat" /> {{ post.replies }}</span>
              <button type="button" class="forum-like" :class="{ on: post.liked }" :aria-pressed="post.liked"
                      :title="post.liked ? '取消点赞' : '赞一下这条帖子'" @click="toggleLike(post, $event)">
                <Icon name="like" /> {{ post.likes }}
              </button>
              <button v-if="me === post.author" type="button" class="forum-del" title="删除帖子" @click="removePost(post)"><Icon name="trash" /></button>
            </div>
          </div>
          <button v-if="post.character && openId !== post.id" type="button" class="forum-character-preview" :aria-label="'展开' + post.character.name" @click="toggle(post)">
            <Avatar :name="post.character.name" :id="post.character.id" />
            <span><strong>{{ post.character.name }}</strong><small>{{ [post.character.category, post.character.species, post.character.occupation].filter(Boolean).join(' · ') }}</small>
              <span>{{ excerpt(post.character.summary) }}</span><small>展开角色分享 →</small></span>
          </button>
          <p v-else-if="!post.character && openId !== post.id" class="forum-excerpt">{{ excerpt(post.body) }}</p>
          <div v-if="post.images.length && openId !== post.id" class="forum-images" :class="{ single: post.images.length === 1 }">
            <button v-for="(id, index) in post.images.slice(0, 3)" :key="id" type="button" @click="toggle(post)">
              <img :src="imageUrl(id)" alt="帖子配图" loading="lazy">
              <span v-if="index === 2 && post.images.length > 3" class="forum-images-more">+{{ post.images.length - 3 }}</span>
            </button>
          </div>
          <CommunityActions v-if="me && me !== post.author" :target="post.id" :kinds="['report-post']" />
          <div v-if="openId === post.id" class="forum-detail">
            <p v-for="(line, i) in detail?.body.split('\n')" :key="i" class="forum-paragraph"
               :class="{ 'forum-quote': line.trim().startsWith('——') }">{{ line || '\u00a0' }}</p>
            <div v-if="detail?.images.length" class="forum-images detail">
              <a v-for="id in detail.images" :key="id" :href="imageUrl(id)" target="_blank" rel="noreferrer"><img :src="imageUrl(id)" alt="帖子配图" loading="lazy"></a>
            </div>
            <a v-if="detail?.character" class="forum-character-preview" :href="'/characters/' + detail.character.id">
              <Avatar :name="detail.character.name" :id="detail.character.id" /><span><strong>{{ detail.character.name }}</strong><small>打开完整角色档案 →</small></span>
            </a>
            <p v-if="!detail" class="muted">正在载入…</p>
            <div class="forum-detail-bar">
              <button type="button" class="forum-like big" :class="{ on: post.liked }" :aria-pressed="post.liked" @click="toggleLike(post, $event)">
                <Icon name="like" /> {{ post.liked ? '已赞' : '点赞' }} · {{ post.likes }}
              </button>
              <small v-if="me === post.author" class="forum-own-hint"><Icon name="bell" /> 别人赞了这条帖子，你的铃铛会亮红点</small>
            </div>
            <a v-if="detail && me" :href="'/messages?sharePost=' + encodeURIComponent(detail.id)" class="visitor-list-link"><Icon name="share" /> 私信分享帖子</a>
            <h3><Icon name="chat" /> 回复 · {{ detail?.replies.length ?? 0 }}</h3>
            <ul v-if="detail?.replies.length" class="forum-replies">
              <li v-for="reply in detail.replies" :key="reply.id" class="forum-reply">
                <div class="forum-reply-head">
                  <a class="visitor-list-link" :href="'/me?visitor=' + encodeURIComponent(reply.author)"><VisitorAvatar :name="reply.author" /><strong>{{ reply.author }}</strong><LevelBadge :level="reply.authorLevel" /></a>
                  <em v-if="reply.replyTo" class="forum-reply-to">回复 @{{ reply.replyTo }}</em>
                  <small>{{ time(reply.createdAt) }}</small>
                  <button v-if="me && (reply.mine || me === reply.author)" type="button" class="forum-del" title="删除这条回复" @click="removeReply(reply)"><Icon name="trash" /></button>
                  <CommunityActions v-if="me && me !== reply.author" :target="reply.id" :kinds="['report-reply']" />
                  <CommunityActions v-if="me && me !== reply.author" :target="reply.author" :kinds="['hide']" @changed="detail && (detail.replies = detail.replies.filter(item => item.author !== reply.author))" />
                  <button type="button" class="forum-reply-btn" @click="targetReply(reply.author)"><Icon name="reply" /> 回复</button>
                </div>
                <p v-if="reply.body && reply.body !== '[图片]'">{{ reply.body }}</p>
                <div v-if="reply.imageIds?.length" class="forum-reply-images">
                  <a v-for="id in reply.imageIds" :key="id" :href="imageUrl(id)" target="_blank" rel="noreferrer">
                    <img :src="imageUrl(id)" alt="回复配图" loading="lazy">
                  </a>
                </div>
              </li>
            </ul>
            <p v-else class="muted">还没有回复。</p>
            <form v-if="me" class="forum-reply-form" @submit.prevent="sendReply()">
              <div v-if="replyTo" class="forum-reply-target">
                正在回复 <strong>@{{ replyTo }}</strong>
                <button type="button" aria-label="取消回复这一楼" @click="replyTo = ''">×</button>
              </div>
              <div v-if="replyImagePreviews.length" class="forum-reply-previews">
                <span v-for="(preview, index) in replyImagePreviews" :key="preview">
                  <img :src="preview" alt="待发送图片">
                  <button type="button" :aria-label="'移除第 ' + (index + 1) + ' 张图片'" @click="removeReplyImage(index)">×</button>
                </span>
              </div>
              <textarea ref="replyBox" v-model.trim="replyText" maxlength="2000" rows="3"
                        :placeholder="replyTo ? '回复 @' + replyTo + '…' : '写下你的回复，可以配图或表情…'"></textarea>
              <div v-if="replyEmojiOpen" class="forum-emoji-panel">
                <button v-for="emoji in emojisReply" :key="emoji" type="button" @click="addReplyEmoji(emoji)">{{ emoji }}</button>
              </div>
              <div class="forum-reply-tools">
                <button type="button" class="forum-media-btn" @click="pickReplyImage"><Icon name="image" /> 图片</button>
                <button type="button" class="forum-media-btn" :class="{ on: replyEmojiOpen }" @click="replyEmojiOpen = !replyEmojiOpen"><Icon name="star" /> 表情</button>
                <input ref="replyFileInput" type="file" accept="image/jpeg,image/png,image/webp" multiple hidden @change="uploadReplyImages">
                <small>{{ replyImageIds.length }}/{{ maxReplyImages }}</small>
                <span class="forum-reply-count" :class="{ warn: replyText.length > 1800 }">{{ replyText.length }}/2000</span>
                <button class="primary" type="submit" :disabled="busy || (!replyText.trim() && !replyImageIds.length)" @click="sendReply($event)"><Icon name="arrow" /> 发送回复</button>
              </div>
            </form>
            <a v-else class="forum-reply-login" href="/me">登录后回复</a>
          </div>
        </li>
      </ul>

      <section class="forum-composer" :class="{ open: composeOpen, signed: !!me }">
        <template v-if="me">
          <button v-if="!composeOpen" type="button" class="forum-composer-bar" @click="composeOpen = true">
            <VisitorAvatar :name="me" />
            <span>以 <strong>{{ me }}</strong> 的身份说点什么…</span>
            <em><Icon name="image" /> 图片</em>
            <em><Icon name="star" /> 表情</em>
          </button>
          <form v-else class="forum-composer-form" @submit.prevent="publish()">
            <header class="forum-composer-head">
              <VisitorAvatar :name="me" />
              <span><strong>{{ me }}</strong><small>发到「{{ boardLabel(draft.board) }}」板块</small></span>
              <button type="button" class="forum-composer-close" title="收起" @click="composeOpen = false"><Icon name="back" /></button>
            </header>
            <div class="forum-composer-fields">
              <input v-model.trim="draft.title" maxlength="120" placeholder="标题（留空就用正文第一行）" aria-label="帖子标题">
              <select v-model="draft.board" aria-label="板块">
                <option v-for="board in boards" :key="board.key" :value="board.key">{{ board.label }}</option>
              </select>
            </div>
            <label class="forum-composer-body">
              <textarea v-model.trim="draft.body" maxlength="5000" rows="4" placeholder="分享你的想法、故事或问题…" aria-label="帖子内容"></textarea>
            </label>
            <div v-if="emojiOpen" class="forum-emoji-panel">
              <button v-for="emoji in emojis" :key="emoji" type="button" @click="addEmoji(emoji)">{{ emoji }}</button>
            </div>
            <ul v-if="imagePreviews.length" class="forum-image-previews">
              <li v-for="(preview, index) in imagePreviews" :key="preview">
                <img :src="preview" alt="待发布图片">
                <button type="button" title="移除图片" @click="removeImage(index)"><Icon name="trash" /></button>
              </li>
            </ul>
            <div class="forum-composer-foot">
              <div class="forum-media-actions">
                <button type="button" class="forum-media-btn" @click="pickImage"><Icon name="image" /> 图片</button>
                <button type="button" class="forum-media-btn" :class="{ on: emojiOpen }" @click="emojiOpen = !emojiOpen"><Icon name="star" /> 表情</button>
                <input ref="fileInput" type="file" accept="image/jpeg,image/png,image/webp" multiple hidden @change="uploadImages">
                <small>{{ imageIds.length }}/{{ maxImages }}</small>
              </div>
              <PostAudience v-model:visibility="visibility" v-model:audience="audience" />
              <button class="primary" type="submit" :disabled="busy || (!draft.body.trim() && !imageIds.length)" @click="publish($event)"><Icon name="plus" /> 发布帖子</button>
            </div>
          </form>
        </template>
        <div v-else class="forum-login">
          <p><Icon name="user" /> 登录访客账号后就能发帖和回复。</p>
          <a class="primary" href="/me"><Icon name="arrow" /> 去登录</a>
        </div>
        <p v-if="status" class="forum-status" role="status">{{ status }}</p>
      </section>
    </section>
  </div>
</template>
