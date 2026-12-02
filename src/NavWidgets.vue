<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { campusQuotes as quotes } from './campus-daily'
import Icon from './Icon.vue'

const now = ref(new Date())
const weatherOptions = ['晴', '雨']
const weather = ref(localStorage.getItem('pine-campus-weather') ?? '晴')
const quoteIndex = ref(Math.floor(Math.random() * quotes.length))

type TimePrefs = { hour12: boolean; seconds: boolean; date: boolean }
const defaults: TimePrefs = { hour12: false, seconds: false, date: false }
const prefs = ref<TimePrefs>({ ...defaults })
try { Object.assign(prefs.value, JSON.parse(localStorage.getItem('pine-time-prefs') ?? '{}')) } catch { /* 忽略损坏的设置 */ }
const timePanel = ref(false)
const timeWrap = ref<HTMLElement>()
function savePrefs() { localStorage.setItem('pine-time-prefs', JSON.stringify(prefs.value)) }
function resetPrefs() { prefs.value = { ...defaults }; savePrefs() }

let clockTimer: ReturnType<typeof setInterval>
let quoteTimer: ReturnType<typeof setInterval>

const time = computed(() => new Intl.DateTimeFormat('zh-CN', {
  hour: '2-digit', minute: '2-digit',
  hour12: prefs.value.hour12,
  ...(prefs.value.seconds ? { second: '2-digit' } : {}),
}).format(now.value))
const weekday = computed(() => new Intl.DateTimeFormat('zh-CN', { weekday: 'short' }).format(now.value))
const dateText = computed(() => new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric' }).format(now.value))
const quote = computed(() => quotes[quoteIndex.value])

onMounted(() => {
  clockTimer = setInterval(() => { now.value = new Date() }, 1000)
  quoteTimer = setInterval(() => { quoteIndex.value = (quoteIndex.value + 1) % quotes.length }, 3 * 60 * 1000)
  document.addEventListener('click', onDocClick)
})
onUnmounted(() => {
  clearInterval(clockTimer); clearInterval(quoteTimer)
  document.removeEventListener('click', onDocClick)
})
function onDocClick(event: MouseEvent) {
  if (timePanel.value && timeWrap.value && !timeWrap.value.contains(event.target as Node)) timePanel.value = false
}

function cycleWeather() {
  const next = (weatherOptions.indexOf(weather.value) + 1) % weatherOptions.length
  weather.value = weatherOptions[next >= 0 ? next : 0]
  localStorage.setItem('pine-campus-weather', weather.value)
  window.dispatchEvent(new CustomEvent('pine-weather', { detail: weather.value }))
}
function cycleQuote() {
  quoteIndex.value = (quoteIndex.value + 1) % quotes.length
  clearInterval(quoteTimer)
  quoteTimer = setInterval(() => { quoteIndex.value = (quoteIndex.value + 1) % quotes.length }, 3 * 60 * 1000)
}
</script>
<template>
  <div class="bar-widgets" aria-label="松界小组件">
    <button type="button" class="bw-item" title="点击切换天气" @click="cycleWeather"><Icon name="cloud" /> {{ weather }}</button>
    <div ref="timeWrap" class="bw-time-wrap">
      <button type="button" class="bw-item" :aria-expanded="timePanel" title="点击设置时间显示" @click="timePanel = !timePanel">
        <Icon name="clock" /> {{ time }} <small>{{ weekday }}</small><Icon name="settings" />
      </button>
      <div v-if="timePanel" class="bw-panel" role="group" aria-label="时间显示设置">
        <label>时间格式 <select v-model="prefs.hour12" @change="savePrefs"><option :value="false">24 小时制</option><option :value="true">12 小时制</option></select></label>
        <label class="bw-check"><input v-model="prefs.seconds" type="checkbox" @change="savePrefs"> 显示秒数</label>
        <label class="bw-check"><input v-model="prefs.date" type="checkbox" @change="savePrefs"> 显示日期</label>
        <p class="bw-preview">{{ time }}{{ prefs.date ? ' · ' + dateText : '' }} {{ weekday }}</p>
        <div class="bw-panel-actions"><button type="button" @click="resetPrefs">恢复默认</button><button type="button" @click="timePanel = false">完成</button></div>
      </div>
    </div>
    <button type="button" class="bw-item bw-quote" title="点击立即切换下一句" @click="cycleQuote">
      <Icon name="logo" />
      <span class="bw-quote-viewport"><span :key="quoteIndex" class="bw-quote-track">{{ quote }}</span></span>
    </button>
  </div>
</template>
