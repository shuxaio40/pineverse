<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import Avatar from './Avatar.vue'
import Icon from './Icon.vue'

type Character = { id: string; name: string; summary: string; biography?: string; category?: string; tags?: string }
const props = defineProps<{ items: Character[] }>()

const order = ref<number[]>([])
const index = ref(0)
const paused = ref(false)
let autoTimer: ReturnType<typeof setInterval>

function shuffle() {
  const ids = props.items.map((_, i) => i)
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
  }
  order.value = ids
  index.value = 0
}

const total = computed(() => order.value.length)
const current = computed(() => props.items[order.value[index.value]])

function go(delta: number) { if (total.value) index.value = (index.value + delta + total.value) % total.value }
function next() { go(1) }
function prev() { go(-1) }
function keydown(event: KeyboardEvent) {
  if (event.key === 'ArrowLeft') { event.preventDefault(); prev() }
  else if (event.key === 'ArrowRight') { event.preventDefault(); next() }
}
function startAuto() { autoTimer = setInterval(() => { if (!paused.value) next() }, 6000) }
onMounted(() => { shuffle(); startAuto(); window.addEventListener('keydown', keydown) })
onUnmounted(() => { clearInterval(autoTimer); window.removeEventListener('keydown', keydown) })
function manual(delta: number) { go(delta); clearInterval(autoTimer); startAuto() }
</script>
<template>
  <section v-if="total" class="oc-carousel hero-oc" aria-roledescription="轮播" aria-label="松界 OC 闪卡" @mouseenter="paused = true" @mouseleave="paused = false">
    <div class="oc-head">
      <h2><Icon name="users" /> 今日 OC 闪卡</h2>
      <span class="oc-count">{{ index + 1 }} / {{ total }}</span>
    </div>
    <div class="oc-stage" tabindex="0" role="group" :aria-label="'第 ' + (index + 1) + ' 位：' + current.name" @keydown="keydown">
      <button type="button" class="oc-nav oc-prev" title="上一位 OC" aria-label="上一位 OC" @click="manual(-1)"><Icon name="back" /></button>
      <Transition name="oc-swap" mode="out-in">
        <article :key="current.id" class="oc-card">
          <div class="oc-avatar"><Avatar :name="current.name" :id="current.id" /></div>
          <div class="oc-info">
            <h3>{{ current.name }}</h3>
            <p v-if="current.category || current.tags" class="oc-meta">{{ [current.category, current.tags].filter(Boolean).join(' · ') }}</p>
            <p v-if="current.summary && current.summary !== '无'" class="oc-summary">{{ current.summary }}</p>
            <p v-else class="oc-summary muted">这位 OC 还没有简介。</p>
            <a class="oc-link" :href="'/characters/' + current.id" title="查看这位 OC 的完整档案">查看完整档案 <Icon name="arrow" /></a>
          </div>
        </article>
      </Transition>
      <button type="button" class="oc-nav oc-next" title="下一位 OC" aria-label="下一位 OC" @click="manual(1)"><Icon name="arrow" /></button>
    </div>
    <div class="oc-dots" role="tablist" aria-label="选择 OC">
      <button v-for="(id, i) in order" :key="id" type="button" role="tab" :aria-selected="i === index" :class="{ on: i === index }" :title="'第 ' + (i + 1) + ' 位：' + items[id].name" @click="index = i"></button>
    </div>
  </section>
</template>
