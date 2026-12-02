<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import Avatar from './Avatar.vue'
import Icon from './Icon.vue'
import { rosterPage } from './roster'

type Character = { id: string; name: string; summary: string; category?: string; tags?: string; pinned?: boolean; mine?: boolean }
const props = defineProps<{ characters: Character[] }>()

const query = ref('')
const matching = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  if (!keyword) return props.characters
  return props.characters.filter(item => [item.name, item.summary, item.category, item.tags].join(' ').toLowerCase().includes(keyword))
})

/* 分组：全部 + 每个归属，顺序按角色排序里第一次出现的顺序 */
const groups = computed(() => {
  const order: string[] = []
  const counts = new Map<string, number>()
  for (const item of matching.value) {
    const name = item.category?.trim() || '未分类'
    if (!counts.has(name)) order.push(name)
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  return [
    { name: '全部', items: matching.value },
    ...order.map(name => ({ name, items: matching.value.filter(item => (item.category?.trim() || '未分类') === name) })),
  ]
})

const page = ref(0)
const pages = computed(() => groups.value)
const current = computed(() => pages.value[Math.min(page.value, pages.value.length - 1)] ?? { name: '全部', items: [] })

watch(matching, () => { page.value = 0 })
watch([page, pages], () => {
  if (page.value > pages.value.length - 1) page.value = 0
  rosterPage.value = { index: page.value + 1, total: Math.max(pages.value.length, 1) }
}, { immediate: true })
onUnmounted(() => { rosterPage.value = { index: 1, total: 1 } })

function turn(delta: number) {
  const total = pages.value.length
  if (total < 2) return
  page.value = (page.value + delta + total) % total
}
function keydown(event: KeyboardEvent) {
  const target = event.target as HTMLElement | null
  if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return
  if (event.key === 'ArrowLeft') turn(-1)
  else if (event.key === 'ArrowRight') turn(1)
}
onMounted(() => window.addEventListener('keydown', keydown))
onUnmounted(() => window.removeEventListener('keydown', keydown))
</script>

<template>
  <section class="roster-page" aria-labelledby="roster-title">
    <div class="roster-shell">
      <header class="roster-banner">
        <div class="roster-banner-copy">
          <p class="roster-kicker">PineVerse · 松界</p>
          <h1 id="roster-title">角色名录</h1>
        </div>
        <label class="roster-search">
          <Icon name="search" />
          <input v-model="query" type="search" placeholder="搜索角色" aria-label="按名称或简介搜索角色">
        </label>
      </header>

      <article class="roster-card">
        <header class="roster-card-head">
          <h2>{{ current.name === '全部' ? '松界全体居民' : current.name }}</h2>
          <p>{{ current.items.length }} 位角色</p>
        </header>

        <div class="roster-body">
          <template v-if="current.items.length">
            <h3 v-if="current.name === '全部'" class="roster-group">全部</h3>
            <ul class="roster-grid">
              <li v-for="item in current.items" :key="item.id">
                <a :href="'/characters/' + item.id" :title="'查看 ' + item.name + ' 的完整档案'">
                  <span class="roster-slot"><Avatar :name="item.name" :id="item.id" /></span>
                  <span class="roster-name">{{ item.name }}</span>
                  <span v-if="item.mine" class="roster-mine" title="你自己创建的角色，只有你能在名录里看到">我的</span>
                </a>
              </li>
            </ul>
          </template>
          <p v-else class="roster-empty">{{ props.characters.length ? '没有找到匹配的角色。' : '还没有公开的角色。' }}</p>
        </div>
      </article>

      <button type="button" class="roster-arrow left" title="上一个归属" aria-label="上一个归属"
              :disabled="pages.length < 2" @click="turn(-1)"><Icon name="back" /></button>
      <button type="button" class="roster-arrow right" title="下一个归属" aria-label="下一个归属"
              :disabled="pages.length < 2" @click="turn(1)"><Icon name="arrow" /></button>
    </div>
  </section>
</template>
