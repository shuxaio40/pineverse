<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import Icon from './Icon.vue'
import { dismissToast, pushToast, toasts } from './toast'
import { displayName } from './names'

type Latest = { id: string; body: string; imageId: string | null; createdAt: string; from: { name: string } }

const missing = ref(new Set<string>())
const SEEN_KEY = 'pine-toast-seen'
const seen = new Set<string>()
try {
  for (const id of JSON.parse(sessionStorage.getItem(SEEN_KEY) || '[]') as string[]) seen.add(id)
} catch { /* 忽略损坏的缓存 */ }

function remember(id: string) {
  seen.add(id)
  try { sessionStorage.setItem(SEEN_KEY, JSON.stringify([...seen].slice(-40))) } catch { /* 存不下就算了 */ }
}

const avatarUrl = (name: string) => '/api/visitor/user/' + encodeURIComponent(name) + '/avatar'
let timer: number | undefined
let ticker: number | undefined
let booted = false

/* 只在没看私信页的时候提示，正在聊天就不打扰 */
async function poll() {
  if (document.hidden || location.pathname === '/messages') return
  try {
    const response = await fetch('/api/messages/latest')
    if (!response.ok) return
    const latest = await response.json() as Latest | null
    if (!latest || seen.has(latest.id)) return
    const age = Date.now() - new Date(latest.createdAt).getTime()
    if (!booted) {
      booted = true
      /* 刚进来不补报旧消息，只提示一分钟内刚到的那条 */
      if (age > 60_000) { remember(latest.id); return }
    }
    const body = latest.body || (latest.imageId ? '[图片]' : '给你发来一条私信')
    remember(latest.id)
    pushToast({
      kind: 'message',
      title: displayName(latest.from.name),
      body: body.length > 54 ? body.slice(0, 54) + '…' : body,
      avatar: latest.from.name,
      href: '/messages?with=' + encodeURIComponent(latest.from.name),
    }, 9000)
  } catch { /* 离线时静默 */ }
}

onMounted(() => {
  timer = window.setTimeout(() => { void poll() }, 2200)
  ticker = window.setInterval(() => { void poll() }, 15000)
})
onBeforeUnmount(() => {
  if (timer) window.clearTimeout(timer)
  if (ticker) window.clearInterval(ticker)
})
</script>

<template>
  <div class="toast-stack" aria-live="polite">
    <TransitionGroup name="toast">
      <div v-for="item in toasts" :key="item.id" class="toast" :class="'toast-' + item.kind">
        <component :is="item.href ? 'a' : 'div'" class="toast-main" :href="item.href" @click="dismissToast(item.id)">
          <span class="toast-avatar">
            <img v-if="item.avatar && !missing.has(item.avatar)" :src="avatarUrl(item.avatar)" alt="" @error="missing.add(item.avatar!)">
            <Icon v-else :name="item.kind === 'message' ? 'chat' : item.kind === 'success' ? 'check' : 'bell'" />
          </span>
          <span class="toast-text">
            <strong>{{ item.title }}</strong>
            <small>{{ item.body }}</small>
          </span>
          <span v-if="item.href" class="toast-go" aria-hidden="true"><Icon name="arrow" /></span>
        </component>
        <button type="button" class="toast-close" aria-label="关闭提示" @click.stop="dismissToast(item.id)"><Icon name="plus" /></button>
      </div>
    </TransitionGroup>
  </div>
</template>
