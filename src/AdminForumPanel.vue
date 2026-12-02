<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { json, request } from './request'

type Reply = { id: string; body: string; author: { name: string; level?: number } }
type Post = Reply & { title: string; pinned: boolean }
type Details = Post & { replies: Reply[] }

const api = '/api/admin/forum'
const posts = ref<Post[]>([])
const selected = ref<Details>()
const busy = ref(false)
const error = ref('')

async function run(action: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try { await action() }
  catch (reason) { error.value = reason instanceof Error ? reason.message : '论坛操作失败' }
  finally { busy.value = false }
}

async function load() {
  posts.value = await request<Post[]>(api)
}

async function open(id: string) {
  selected.value = await request<Details>(api + '/' + id)
}

function pin(post: Post) {
  void run(async () => {
    await request(api + '/' + post.id + '/pin', json('PUT', { pinned: !post.pinned }))
    post.pinned = !post.pinned
    await load()
  })
}

function removePost(post: Post) {
  if (!window.confirm('确定删除这个帖子及其回复？')) return
  void run(async () => {
    await request(api + '/' + post.id, { method: 'DELETE' })
    selected.value = undefined
    await load()
  })
}

function removeReply(post: Details, reply: Reply) {
  if (!window.confirm('确定删除这条回复？')) return
  void run(async () => {
    await request(api + '/' + post.id + '/replies/' + reply.id, { method: 'DELETE' })
    post.replies = post.replies.filter(item => item.id !== reply.id)
  })
}

onMounted(() => void run(load))
</script>

<template>
  <section class="card" id="admin-forum" aria-labelledby="admin-forum-title">
    <h2 id="admin-forum-title">论坛管理</h2>
    <button type="button" :disabled="busy" @click="run(load)">刷新帖子</button>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-else-if="busy" role="status">正在处理…</p>
    <p v-else-if="!posts.length">暂无帖子。</p>
    <ul v-if="posts.length">
      <li v-for="post in posts" :key="post.id">
        <button type="button" :disabled="busy" @click="run(() => open(post.id))">
          {{ post.pinned ? '置顶 · ' : '' }}{{ post.title }} · {{ post.author.name }}<LevelBadge :level="post.author.level" />
        </button>
      </li>
    </ul>
    <article v-if="selected">
      <h3>{{ selected.title }}</h3>
      <p>{{ selected.author.name }}<LevelBadge :level="selected.author.level" /></p>
      <p class="forum-body">{{ selected.body }}</p>
      <button type="button" :disabled="busy" @click="pin(selected)">{{ selected.pinned ? '取消置顶' : '置顶' }}</button>
      <button type="button" :disabled="busy" @click="removePost(selected)">删除帖子</button>
      <h4>回复</h4>
      <p v-if="!selected.replies.length">暂无回复。</p>
      <ul v-else>
        <li v-for="reply in selected.replies" :key="reply.id">
          <strong>{{ reply.author.name }}<LevelBadge :level="reply.author.level" /></strong>
          <p class="forum-body">{{ reply.body }}</p>
          <button type="button" :disabled="busy" @click="removeReply(selected, reply)">删除回复</button>
        </li>
      </ul>
    </article>
  </section>
</template>

<style scoped>
.forum-body { white-space: pre-wrap; overflow-wrap: anywhere; }
</style>
