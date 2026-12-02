<script setup lang="ts">
import { computed, ref } from 'vue'
import Avatar from './Avatar.vue'
import VisitorAvatar from './VisitorAvatar.vue'
import Icon from './Icon.vue'
import { sessionName } from './session'
import { clearHistory, loadHistory } from './viewing-history'
const revision = ref(0)
const tab = ref<'history' | 'people'>('history')
const history = computed(() => { void revision.value; return sessionName.value ? loadHistory(sessionName.value) : [] })
const people = computed(() => history.value.filter(item => item.kind === '用户').sort((a, b) => b.count - a.count || b.time - a.time).slice(0, 20))
const entries = computed(() => tab.value === 'history' ? history.value : people.value)
function clear() {
  if (!sessionName.value || !window.confirm('清空这个账号在此设备上的浏览记录？')) return
  clearHistory(sessionName.value)
  revision.value++
}
</script>
<template>
  <section class="panel viewing-history">
    <h2><Icon name="history" /> 浏览记录</h2>
    <div class="toolbar">
      <button type="button" :aria-pressed="tab === 'history'" @click="tab = 'history'"><Icon name="history" /> 观看历史 {{ history.length }}</button>
      <button type="button" :aria-pressed="tab === 'people'" @click="tab = 'people'"><Icon name="users" /> 常访问的人 {{ people.length }}</button>
      <button v-if="history.length" type="button" @click="clear">清空记录</button>
    </div>
    <p v-if="!entries.length" class="muted">暂无记录。</p>
    <ul v-else>
      <li v-for="item in entries" :key="item.href">
        <a class="visitor-list-link" :href="item.href">
          <VisitorAvatar v-if="item.kind === '用户'" :name="item.title" />
          <Avatar v-else-if="item.kind === '角色'" :id="item.href.split('/')[2]?.split(/[?#]/)[0]" :name="item.title" />
          <Icon v-else name="chat" /> {{ item.title }}
        </a>
        <small>{{ tab === 'people' ? item.count + ' 次访问' : item.kind + ' · ' + new Date(item.time).toLocaleString('zh-CN') }}</small>
      </li>
    </ul>
  </section>
</template>
