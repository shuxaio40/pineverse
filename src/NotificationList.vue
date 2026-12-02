<script setup lang="ts">
import { onMounted } from 'vue'
import Icon from './Icon.vue'
import { loadNotices, loading, markRead, noticeIcon, notices, signedIn, timeAgo, unread } from './notify'

/* flat：嵌在消息页里时不再套一层 panel 边框 */
defineProps<{ flat?: boolean }>()

onMounted(() => { void loadNotices() })
function visit(link: string, id: string) {
  void markRead([id])
  if (link) location.href = link
}
</script>

<template>
  <section class="notice-page" :class="{ panel: !flat }" aria-labelledby="notice-title">
    <header class="notice-head">
      <div>
        <h2 id="notice-title"><Icon name="bell" /> 消息通知</h2>
        <p>私信、帖子被赞、帖子被回复，都会出现在这里。</p>
      </div>
      <button v-if="unread" type="button" class="notice-read" @click="markRead()"><Icon name="sparkles" /> 全部已读</button>
    </header>
    <p v-if="!signedIn" class="notice-empty">在「我的」登录访客账号后，就能收到消息提醒。</p>
    <p v-else-if="loading && !notices.length" class="notice-empty">正在载入…</p>
    <p v-else-if="!notices.length" class="notice-empty">还没有通知。有人私聊你，或者赞了、回复了你的帖子，就会亮起红点。</p>
    <ul v-else class="notice-list">
      <li v-for="item in notices" :key="item.id" :class="{ unread: !item.read }">
        <button type="button" @click="visit(item.link, item.id)">
          <span class="notice-ico" :class="item.kind"><Icon :name="noticeIcon(item.kind)" /></span>
          <span class="notice-text">
            <strong>{{ item.title }}</strong>
            <span v-if="item.body">{{ item.body }}</span>
          </span>
          <small>{{ timeAgo(item.createdAt) }}</small>
        </button>
      </li>
    </ul>
  </section>
</template>
