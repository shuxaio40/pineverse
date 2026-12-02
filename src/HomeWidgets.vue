<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { campusQuotes as quotes } from './campus-daily'
import Icon from './Icon.vue'
const now = ref(new Date())
const showSeconds = ref(false)
const weather = ref(localStorage.getItem('pine-campus-weather') ?? '晴')
const quote = ref(Math.floor(Math.random() * quotes.length))
const copied = ref(false)
let timer: ReturnType<typeof setInterval>
const time = computed(() => new Intl.DateTimeFormat('zh-CN', {
  hour: '2-digit', minute: '2-digit', ...(showSeconds.value ? { second: '2-digit' } : {}),
}).format(now.value))
onMounted(() => { timer = setInterval(() => { now.value = new Date() }, 1000) })
onUnmounted(() => clearInterval(timer))
function storeWeather() {
  localStorage.setItem('pine-campus-weather', weather.value)
  window.dispatchEvent(new CustomEvent('pine-weather', { detail: weather.value }))
}
async function copyQuote() {
  try { await navigator.clipboard.writeText(quotes[quote.value]); copied.value = true }
  catch { copied.value = false }
}
</script>
<template>
  <section class="home-widgets" aria-label="松界小组件">
    <article class="panel">
      <h2><Icon name="cloud" /> 校园天气</h2>
      <p>为今天的松界选一个天气。</p>
      <label>场景天气 <select v-model="weather" @change="storeWeather">
        <option>晴</option><option>雨</option>
      </select></label>
    </article>
    <article class="panel">
      <h2><Icon name="clock" /> 本机时间</h2>
      <p><time>{{ time }}</time> · {{ now.toLocaleDateString('zh-CN') }}</p>
      <button type="button" :aria-pressed="showSeconds" @click="showSeconds = !showSeconds">{{ showSeconds ? '隐藏秒数' : '显示秒数' }}</button>
    </article>
    <article class="panel">
      <h2><Icon name="logo" /> 松界语录</h2>
      <blockquote>{{ quotes[quote] }}</blockquote>
      <div class="toolbar"><button type="button" @click="quote = (quote + 1) % quotes.length; copied = false">换一句</button>
        <button type="button" @click="copyQuote">{{ copied ? '已复制' : '复制' }}</button></div>
    </article>
  </section>
</template>

