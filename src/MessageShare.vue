<script setup lang="ts">
import { ref, watch } from 'vue'
import Avatar from './Avatar.vue'
import Icon from './Icon.vue'
import { request } from './request'

type Character = { id: string; name: string }
const props = defineProps<{ link: string }>()
const title = ref('')
const character = ref<Character>()
const checked = ref(false)
watch(() => props.link, async (link, _old, onCleanup) => {
  title.value = ''
  character.value = undefined
  checked.value = false
  const abort = new AbortController()
  onCleanup(() => abort.abort())
  const match = /^\/(forum\?post=|characters\/)([a-f0-9-]{36})$/i.exec(link)
  if (!match) return
  try {
    if (match[1] === 'characters/') {
      const item = await request<Character>('/api/characters/' + match[2], { signal: abort.signal })
      if (!abort.signal.aborted) { character.value = item; title.value = item.name }
    } else {
      const post = await request<{ title: string; character?: Character }>('/api/forum/' + match[2], { signal: abort.signal })
      if (!abort.signal.aborted) { title.value = post.title; character.value = post.character }
    }
  } catch { /* 由原页面的访问权限决定能否展示 */ }
  finally { if (!abort.signal.aborted) checked.value = true }
}, { immediate: true })
</script>

<template>
  <a v-if="title" class="message-share-card" :href="link">
    <Avatar v-if="character" :id="character.id" :name="character.name" />
    <Icon v-else name="chat" />
    <span><strong>{{ title }}</strong><small>{{ link.startsWith('/forum') ? '论坛帖子' : '角色档案' }}</small></span>
  </a>
  <span v-else class="message-share-card"><Icon name="lock" /> {{ checked ? '分享内容不可见或已删除' : '正在加载分享…' }}</span>
</template>
