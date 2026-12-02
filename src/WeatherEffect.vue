<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watchEffect } from 'vue'
import { normalizeWeather } from './appearance'

/* 天气只保留两种：晴（没有粒子）与雨（全站下雨），其余氛围效果已移除 */
const weather = ref(localStorage.getItem('pine-campus-weather') ?? '晴')
function sync(event: Event) { weather.value = (event as CustomEvent<string>).detail }
function storageSync(event: StorageEvent) { if (event.key === 'pine-campus-weather' && event.newValue) weather.value = event.newValue }
onMounted(() => {
  window.addEventListener('pine-weather', sync)
  window.addEventListener('storage', storageSync)
})
onUnmounted(() => {
  window.removeEventListener('pine-weather', sync)
  window.removeEventListener('storage', storageSync)
})

const kind = computed(() => normalizeWeather(weather.value))
watchEffect(() => { document.documentElement.dataset.weather = kind.value })

type Drop = { left: number; delay: number; duration: number; length: number; opacity: number }
const rain = ref<Drop[]>([])
function seed() {
  rain.value = Array.from({ length: 84 }, () => ({
    left: Math.random() * 100,
    delay: -Math.random() * 1.6,
    duration: .62 + Math.random() * .5,
    length: 16 + Math.random() * 26,
    opacity: .35 + Math.random() * .45,
  }))
}
seed()
let reseedTimer: ReturnType<typeof setInterval>
onMounted(() => { reseedTimer = setInterval(seed, 30000) })
onUnmounted(() => clearInterval(reseedTimer))
</script>
<template>
  <div v-if="kind === '雨'" class="weather-fx wx-rain-layer" aria-hidden="true">
    <span class="wx-overcast"></span>
    <span v-for="(d, i) in rain" :key="'r' + i" class="wx-rain"
          :style="{ left: d.left + '%', animationDelay: d.delay + 's', animationDuration: d.duration + 's', height: d.length + 'px', opacity: d.opacity }"></span>
  </div>
</template>
