<script setup lang="ts">
import { nextTick, ref } from 'vue'
import Icon from './Icon.vue'
import LevelBadge from './LevelBadge.vue'
import { request } from './request'
import { sessionName } from './session'
type Search = { users: { name: string; level?: number }[]; posts: { id: string; title: string; author: { name: string; level?: number } }[] }
const open = ref(false)
const q = ref('')
const input = ref<HTMLInputElement>()
const result = ref<Search>()
const error = ref('')
const busy = ref(false)
const missingAvatars = ref(new Set<string>())
async function toggle() {
  open.value = !open.value
  if (open.value) { await nextTick(); input.value?.focus() }
}
async function search() {
  if (busy.value || !q.value.trim()) return
  busy.value = true
  result.value = undefined
  error.value = ''
  try { result.value = await request('/api/visitor/search?q=' + encodeURIComponent(q.value.trim())) }
  catch (reason) { error.value = reason instanceof Error ? reason.message : '搜索失败' }
  finally { busy.value = false }
}
</script>
<template>
  <div class="site-search" @keydown.esc="open = false">
    <button type="button" class="nav-bell-toggle" :aria-expanded="open" aria-controls="site-search-panel" @click="toggle"><Icon name="search" /> 搜索</button>
    <section v-if="open" id="site-search-panel" class="panel site-search-panel" aria-label="全站搜索">
      <form v-if="sessionName" class="toolbar" @submit.prevent="search">
        <input ref="input" v-model.trim="q" required maxlength="64" type="search" aria-label="搜索帖子或用户" placeholder="帖子标题、昵称或好友 ID">
        <button type="submit" :disabled="busy">搜索</button>
      </form>
      <p v-else><a href="/me">登录松界</a>后可以搜索用户和帖子。</p>
      <p v-if="error" role="alert">{{ error }}</p>
      <div v-if="result">
        <h3>用户</h3>
        <p v-if="!result.users.length">没有匹配的用户。</p>
        <ul v-else><li v-for="user in result.users" :key="user.name"><a :href="'/me?visitor=' + encodeURIComponent(user.name)"><img v-if="!missingAvatars.has(user.name)" :src="'/api/visitor/user/' + encodeURIComponent(user.name) + '/avatar'" class="search-avatar" alt="" @error="missingAvatars.add(user.name)"><Icon v-else name="user" /> {{ user.name }}<LevelBadge :level="user.level" /></a></li></ul>
        <h3>帖子</h3>
        <p v-if="!result.posts.length">没有匹配的帖子。</p>
        <ul v-else><li v-for="post in result.posts" :key="post.id"><a :href="'/forum?post=' + encodeURIComponent(post.id)">{{ post.title }}</a> <small>{{ post.author.name }}<LevelBadge :level="post.author.level" /></small></li></ul>
      </div>
    </section>
  </div>
</template>
