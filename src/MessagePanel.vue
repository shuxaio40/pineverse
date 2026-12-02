<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import CommunityActions from './CommunityActions.vue'
import MessageShare from './MessageShare.vue'
import LevelBadge from './LevelBadge.vue'
import Icon from './Icon.vue'
import { refreshBadge, unread, unreadMail } from './notify'
import NotificationList from './NotificationList.vue'
import { json, request } from './request'
import { displayName, loadRemarks } from './names'
import { lastSeen } from './presence'
import { celebrate } from './feedback'

type Conversation = {
  id: string; name: string; remark: string; lastActive: string; level?: number; unread: boolean
  last: { body: string; imageId: string | null; createdAt: string; outgoing: boolean }
}
type Partner = { name: string; remark: string; level?: number; lastActive: string; isFriend: boolean }
type Quote = { id: string; body: string; imageId: string | null; outgoing: boolean; author: string }
type Message = { id: string; body: string; imageId: string | null; createdAt: string; outgoing: boolean; replyTo: Quote | null }

const me = ref('')
const tab = ref<'chat' | 'notice'>(location.hash === '#notice' ? 'notice' : 'chat')
const users = ref<string[]>([])
const conversations = ref<Conversation[]>([])
const active = ref('')
const partner = ref<Partner>()
const messages = ref<Message[]>([])
const draft = ref('')
const params = new URLSearchParams(location.search)
const approvedId = /^[a-f0-9-]{36}$/i
const sharePost = params.get('sharePost') ?? ''
const shareCharacter = params.get('shareCharacter') ?? ''
const pendingShare = ref(approvedId.test(sharePost) ? '/forum?post=' + sharePost
  : approvedId.test(shareCharacter) ? '/characters/' + shareCharacter : '')
function isShare(body: string) {
  return /^\/(?:forum\?post=|characters\/)[a-f0-9-]{36}$/i.test(body)
}
const status = ref('')
const busy = ref(false)
const showEmoji = ref(false)
/* 引用某一条私信再回复 */
const quoting = ref<Message>()
function startQuote(item: Message) {
  quoting.value = item
  setTimeout(() => document.querySelector<HTMLInputElement>('.message-input input')?.focus(), 30)
}
function quoteText(item: { body: string }) { return item.body || '[图片]' }
const newChat = ref('')
const chatBody = ref<HTMLElement>()
const fileInput = ref<HTMLInputElement>()
const missingAvatars = ref(new Set<string>())
const avatarUrl = (name: string) => '/api/visitor/user/' + encodeURIComponent(name) + '/avatar'

const builtinEmojis = ['😀', '😂', '🥰', '😍', '🤔', '😭', '😱', '🥺', '😎', '🤗', '👍', '👏', '🙏', '💪', '🎉', '✨', '❤️', '💕', '🌸', '🍀', '🌙', '⭐', '🐶', '🐱', '🐻', '🍊', '🥝', '🍗', '🎮', '📚']
const customEmojis = ref<string[]>([])
const emojiList = computed(() => [...builtinEmojis, ...customEmojis.value])
const customInput = ref('')

function time(value: string) {
  return new Date(value).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}
function preview(message: { body: string; imageId: string | null }) { return message.body || '[图片]' }

async function loadConversations() {
  conversations.value = await request<Conversation[]>('/api/messages/conversations')
}
async function loadPartner(name: string) {
  try { partner.value = await request<Partner>('/api/messages/partner/' + encodeURIComponent(name)) }
  catch { partner.value = undefined }
}
let poll: ReturnType<typeof setInterval> | undefined
watch(newChat, (value, _previous, onCleanup) => {
  users.value = []
  const input = value.trim()
  if (!input || !me.value) return
  const controller = new AbortController()
  const timer = setTimeout(async () => {
    try {
      const result = await request<string[]>('/api/messages/users?q=' + encodeURIComponent(input), { signal: controller.signal })
      if (!controller.signal.aborted) users.value = result
    } catch (error) {
      if (!controller.signal.aborted) status.value = (error as Error).message
    }
  }, 220)
  onCleanup(() => { clearTimeout(timer); controller.abort() })
})

async function refreshMessages() {
  if (busy.value || document.hidden) return
  const name = active.value
  try {
    if (!name || !chatBody.value?.offsetParent) {
      await loadConversations()
      return
    }
    const current = await request<Message[]>('/api/messages/' + encodeURIComponent(name))
    if (active.value === name && !busy.value && current.at(-1)?.id !== messages.value.at(-1)?.id) {
      const panel = chatBody.value
      const nearBottom = !panel || panel.scrollHeight - panel.scrollTop - panel.clientHeight < 80
      messages.value = current
      if (nearBottom) await scrollBottom()
    }
    await loadConversations()
    await refreshBadge()
  } catch { /* 下一次轮询重试 */ }
}
onBeforeUnmount(() => clearInterval(poll))
async function openChat(name: string) {
  active.value = name
  newChat.value = ''
  quoting.value = undefined
  messages.value = await request<Message[]>('/api/messages/' + encodeURIComponent(name))
  await Promise.all([loadPartner(name), loadConversations()])
  await scrollBottom()
}
async function scrollBottom() {
  await nextTick()
  if (chatBody.value) chatBody.value.scrollTop = chatBody.value.scrollHeight
}
async function run(task: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  status.value = ''
  try { await task() }
  catch (error) { status.value = (error as Error).message }
  finally { busy.value = false }
}
function send(event?: MouseEvent) {
  const anchor = event?.currentTarget as HTMLElement | null
  const body = draft.value.trim()
  const share = pendingShare.value
  if (!active.value || (!body && !share) || busy.value) return
  const target = active.value
  const quote = quoting.value?.id ?? ''
  void run(async () => {
    if (share) {
      await request('/api/messages/' + encodeURIComponent(target), json('POST', { body: share, imageId: null }))
      pendingShare.value = ''
    }
    if (body) await request('/api/messages/' + encodeURIComponent(target), json('POST', {
      body, imageId: null, ...(quote ? { replyToId: quote } : {}),
    }))
    if (draft.value.trim() === body) draft.value = ''
    quoting.value = undefined
    await openChat(target)
    celebrate(anchor, quote ? '已引用回复' : '消息已送达')
  })
}
/* 自己的私信自己删 */
function removeMessage(item: Message) {
  if (!window.confirm('删除这条私信？删除后双方都看不到它。')) return
  void run(async () => {
    await request('/api/messages/message/' + item.id, { method: 'DELETE' })
    messages.value = messages.value.filter(row => row.id !== item.id)
    await loadConversations()
  })
}
function addEmoji(emoji: string) { draft.value += emoji; showEmoji.value = false }
function saveCustomEmoji() {
  const value = customInput.value.trim()
  if (!value || customEmojis.value.includes(value)) return
  customEmojis.value.push(value)
  localStorage.setItem('pine-custom-emojis', JSON.stringify(customEmojis.value))
  customInput.value = ''
}
function pickImage() { fileInput.value?.click() }
function uploadImage(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || !active.value) return
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    status.value = '仅支持 JPG、PNG、WebP 图片'
    return
  }
  const target = active.value
  void run(async () => {
    const uploaded = await request<{ id: string }>('/api/messages/image?to=' + encodeURIComponent(target), {
      method: 'POST', headers: { 'Content-Type': file.type }, body: file,
    })
    await request('/api/messages/' + encodeURIComponent(target), json('POST', { body: '', imageId: uploaded.id }))
    await openChat(target)
    celebrate(fileInput.value?.closest('.message-compose') ?? null, '图片已发送')
  })
}

onMounted(async () => {
  try {
    const saved = JSON.parse(localStorage.getItem('pine-custom-emojis') || '[]') as string[]
    customEmojis.value = saved.filter(item => typeof item === 'string' && item.length <= 8)
  } catch { customEmojis.value = [] }
  const account = await request<{ name: string | null }>('/api/visitor/me')
  me.value = account.name ?? ''
  if (!me.value) { status.value = '请先登录访客账号'; return }
  await Promise.all([loadConversations(), loadRemarks()])
  poll = setInterval(() => { void refreshMessages() }, 4500)
  /* 从通知或私信链接直接打开某个人：/messages?with=名字 */
  const partner = new URLSearchParams(location.search).get('with')
  if (partner && partner !== me.value) {
    try { await openChat(partner) } catch { status.value = '找不到这位用户' }
  }
})
</script>

<template>
  <div class="panel message-layout message-page">
    <header class="message-page-head">
      <div class="message-page-title">
        <span class="message-page-icon" aria-hidden="true"><Icon name="chat" /></span>
        <div><h1>消息</h1><p>私信和站内通知都在这一张卡片里，随时切换。</p></div>
      </div>
      <nav class="message-page-tabs" aria-label="消息分类">
        <button type="button" :aria-pressed="tab === 'chat'" @click="tab = 'chat'"><Icon name="chat" /> 私信 <em v-if="unreadMail">{{ unreadMail }}</em></button>
        <button type="button" :aria-pressed="tab === 'notice'" @click="tab = 'notice'"><Icon name="bell" /> 通知 <em v-if="unread">{{ unread }}</em></button>
      </nav>
    </header>
    <NotificationList v-if="tab === 'notice'" flat />
    <div v-else class="message-grid">
    <aside class="message-side">
      <h2><Icon name="chat" /> 私信</h2>
      <div v-if="pendingShare" class="message-share-pending">
        <p>选择收件人，再发送分享。</p>
        <MessageShare :link="pendingShare" />
        <button type="button" :disabled="busy" @click="pendingShare = ''">取消分享</button>
      </div>
      <div v-if="me" class="message-new">
        <label>收件人账号 <input v-model="newChat" maxlength="24" placeholder="输入昵称搜索"></label>
      </div>
      <ul v-if="users.length" class="message-conversations" aria-label="匹配的收件人">
        <li v-for="name in users" :key="name"><button type="button" :disabled="busy" @click="run(() => openChat(name))">{{ name }}</button></li>
      </ul>
      <ul class="message-conversations">
        <li v-if="!conversations.length" class="muted">还没有会话，选个用户开始聊天吧。</li>
        <li v-for="item in conversations" :key="item.id">
          <button type="button" :class="{ on: active === item.name }" @click="run(() => openChat(item.name))">
            <span class="message-avatar"><img v-if="!missingAvatars.has(item.name)" :src="avatarUrl(item.name)" alt="" @error="missingAvatars.add(item.name)"><Icon v-else name="user" /></span>
            <span class="message-conv-text">
              <strong>{{ displayName(item.name) }}<LevelBadge :level="item.level" /><i v-if="item.unread" class="message-unread">新</i></strong>
              <small>{{ preview(item.last) }}</small>
              <em class="message-presence"><span class="presence-dot" :class="{ on: lastSeen(item.lastActive) === '在线' }" />{{ lastSeen(item.lastActive) }}</em>
            </span>
          </button>
        </li>
      </ul>
    </aside>
    <section class="message-chat">
      <template v-if="active">
        <header class="message-chat-head">
          <a class="message-avatar" :href="'/me?visitor=' + encodeURIComponent(active)" :aria-label="'查看 ' + active + ' 的主页'"><img v-if="!missingAvatars.has(active)" :src="avatarUrl(active)" alt="" @error="missingAvatars.add(active)"><Icon v-else name="user" /></a>
          <span class="message-head-info"><strong>{{ displayName(active) }}<LevelBadge :level="partner?.level" /></strong><small class="message-presence"><span class="presence-dot" :class="{ on: lastSeen(partner?.lastActive) === '在线' }" />{{ lastSeen(partner?.lastActive) }}</small></span>
          <a class="message-head-link" :href="'/me?visitor=' + encodeURIComponent(active)" title="查看主页"><Icon name="arrow" /></a>
        </header>
        <CommunityActions :key="active" :target="active" :kinds="messages.some(item => !item.outgoing) && !partner?.isFriend ? ['accept', 'block', 'report-user'] : ['block', 'report-user']" />
        <div ref="chatBody" class="message-body">
          <p v-if="!messages.length" class="muted">还没有消息，打个招呼吧。</p>
          <div v-for="item in messages" :key="item.id" class="message-row" :class="{ mine: item.outgoing }">
            <a class="message-avatar message-bubble-avatar" :href="item.outgoing ? '/me' : '/me?visitor=' + encodeURIComponent(active)" :aria-label="item.outgoing ? '查看我的主页' : '查看 ' + active + ' 的主页'">
              <img v-if="!missingAvatars.has(item.outgoing ? me : active)" :src="avatarUrl(item.outgoing ? me : active)" alt="" @error="missingAvatars.add(item.outgoing ? me : active)">
              <Icon v-else name="user" />
            </a>
            <div class="message-bubble-wrap">
              <div class="message-bubble">
                <blockquote v-if="item.replyTo" class="message-quote" :class="{ mine: item.replyTo.outgoing }">
                  <strong>{{ displayName(item.replyTo.author) }}</strong>
                  <span>{{ quoteText(item.replyTo) }}</span>
                </blockquote>
                <img v-if="item.imageId" class="message-image" :src="'/api/messages/image/' + item.imageId" alt="图片消息">
                <MessageShare v-if="isShare(item.body)" :link="item.body" />
                <p v-else-if="item.body">{{ item.body }}</p>
                <small>{{ time(item.createdAt) }}</small>
              </div>
              <div class="message-bubble-tools">
                <button type="button" title="引用这条消息" @click="startQuote(item)"><Icon name="reply" /> 引用</button>
                <button v-if="item.outgoing" type="button" class="danger" title="删除这条私信" @click="removeMessage(item)"><Icon name="trash" /> 删除</button>
              </div>
            </div>
          </div>
        </div>
        <div class="message-compose">
          <div v-if="showEmoji" class="message-emoji-panel">
            <button v-for="emoji in emojiList" :key="emoji" type="button" @click="addEmoji(emoji)">{{ emoji }}</button>
            <form class="message-emoji-add" @submit.prevent="saveCustomEmoji">
              <input v-model="customInput" maxlength="8" placeholder="添加自定义表情" aria-label="自定义表情">
              <button type="submit"><Icon name="plus" /></button>
            </form>
          </div>
          <div class="message-tools">
            <button type="button" title="表情" @click="showEmoji = !showEmoji"><Icon name="star" /></button>
            <button type="button" title="发送图片" @click="pickImage"><Icon name="image" /></button>
            <input ref="fileInput" type="file" accept="image/jpeg,image/png,image/webp" hidden @change="uploadImage">
          </div>
          <div v-if="quoting" class="message-quote-target">
            <Icon name="reply" />
            <span>引用 <strong>{{ quoting.outgoing ? '我' : displayName(active) }}</strong>：{{ quoteText(quoting) }}</span>
            <button type="button" aria-label="取消引用" @click="quoting = undefined">×</button>
          </div>
          <form class="message-input" @submit.prevent="send()">
            <input v-model="draft" maxlength="2000" placeholder="写消息…" aria-label="消息内容">
            <button class="primary" type="submit" :disabled="busy || !draft.trim() && !pendingShare" @click="send($event)"><Icon name="arrow" /> 发送</button>
          </form>
        </div>
      </template>
      <div v-else class="message-idle"><Icon name="chat" /><p>选一位用户开始私信</p></div>
    </section>
    </div>
    <p v-if="status" class="message-status" role="status">{{ status }}</p>
  </div>
</template>
