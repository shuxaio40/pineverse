<script setup lang="ts">
import { onMounted, ref } from 'vue'
import Icon from './Icon.vue'
import {
  applyAppearance, backgrounds, clearCustomBackground, currentBackground, currentPalette,
  hasCustomBackground, palettes, saveCustomBackground, setBackground, setGlass, setGlassBlur, setHover, setPalette,
} from './appearance'

const mode = ref(localStorage.getItem('pine-theme') || 'system')
const palette = ref(currentPalette())
const background = ref(currentBackground())
const hover = ref(localStorage.getItem('pine-hover') !== 'off')
const glass = ref(localStorage.getItem('pine-glass') !== 'off')
const blur = ref(Number(localStorage.getItem('pine-glass-blur') || 18))
const status = ref('')
const custom = ref(hasCustomBackground())
const file = ref<HTMLInputElement>()

function storeMode() {
  localStorage.setItem('pine-theme', mode.value)
  document.documentElement.dataset.theme = mode.value
  window.dispatchEvent(new CustomEvent('pine-theme', { detail: mode.value }))
  status.value = '外观模式已切换'
}
function choose(key: string) {
  palette.value = key
  setPalette(key)
  status.value = '主题色已更新'
}
function chooseBackground(key: string) {
  if (key === 'custom' && !custom.value) { file.value?.click(); return }
  background.value = key
  setBackground(key)
  status.value = '背景已更新'
}
function toggleHover() { setHover(hover.value) }
function toggleGlass() { setGlass(glass.value) }
function storeBlur() { setGlassBlur(blur.value) }
async function upload(event: Event) {
  const picked = (event.target as HTMLInputElement).files?.[0]
  if (!picked) return
  try {
    await saveCustomBackground(picked)
    custom.value = true
    background.value = 'custom'
    status.value = '自定义背景已保存到本机'
  } catch (error) { status.value = error instanceof Error ? error.message : '背景保存失败' }
  finally { if (file.value) file.value.value = '' }
}
function resetCustom() {
  clearCustomBackground()
  custom.value = false
  background.value = currentBackground()
  status.value = '自定义背景已清除'
}
onMounted(() => { applyAppearance() })
</script>

<template>
  <section class="appearance panel">
    <header class="appearance-head">
      <div>
        <p class="eyebrow">APPEARANCE</p>
        <h2><Icon name="sparkles" /> 外观与背景</h2>
        <p>主题色、背景、玻璃质感和悬停动效都可以自己调。设置只保存在这台设备的浏览器里，其他访客看不到。</p>
      </div>
      <a class="privacy-back" href="/me"><Icon name="back" /> 返回我的</a>
    </header>

    <div class="appearance-section">
      <h3><Icon name="moon" /> 明暗模式</h3>
      <div class="appearance-choices" role="radiogroup" aria-label="明暗模式">
        <button v-for="item in [{ key: 'system', label: '跟随系统' }, { key: 'light', label: '浅色' }, { key: 'dark', label: '深色' }]"
                :key="item.key" type="button" role="radio" :aria-checked="mode === item.key"
                :class="{ on: mode === item.key }" @click="mode = item.key; storeMode()">{{ item.label }}</button>
      </div>
    </div>

    <div class="appearance-section">
      <h3><Icon name="sun" /> 主题色</h3>
      <div class="appearance-palettes">
        <button v-for="item in palettes" :key="item.key" type="button" class="appearance-palette"
                :class="{ on: palette === item.key }" :aria-pressed="palette === item.key" @click="choose(item.key)">
          <span class="appearance-swatch" :style="{ '--swatch-light': item.light, '--swatch-dark': item.dark }"></span>
          <strong>{{ item.label }}</strong>
          <small>{{ item.hint }}</small>
        </button>
      </div>
    </div>

    <div class="appearance-section">
      <h3><Icon name="image" /> 页面背景</h3>
      <div class="appearance-backgrounds">
        <button v-for="item in backgrounds" :key="item.key" type="button" class="appearance-background"
                :class="[item.key, { on: background === item.key }]" @click="chooseBackground(item.key)">
          <span class="appearance-bg-preview"></span>
          <strong>{{ item.label }}</strong>
          <small>{{ item.hint }}</small>
        </button>
      </div>
      <input ref="file" class="visually-hidden" type="file" accept="image/png,image/jpeg,image/webp" @change="upload">
      <div class="appearance-inline">
        <button type="button" @click="file?.click()"><Icon name="upload" /> 上传本机图片</button>
        <button v-if="custom" type="button" @click="resetCustom"><Icon name="trash" /> 清除自定义背景</button>
      </div>
    </div>

    <div class="appearance-section">
      <h3><Icon name="settings" /> 卡片与动效</h3>
      <label class="privacy-toggle">
        <span><strong>玻璃拟态卡片</strong><small>半透明 + 背景模糊 + 白色内亮边</small></span>
        <input v-model="glass" type="checkbox" @change="toggleGlass"><i aria-hidden="true"></i>
      </label>
      <label v-if="glass" class="appearance-blur">
        <span>模糊强度 <strong>{{ blur }}px</strong></span>
        <input v-model.number="blur" type="range" min="4" max="34" step="1" @change="storeBlur">
      </label>
      <label class="privacy-toggle">
        <span><strong>悬停放大</strong><small>鼠标移上去，模块微微放大突出</small></span>
        <input v-model="hover" type="checkbox" @change="toggleHover"><i aria-hidden="true"></i>
      </label>
    </div>

    <p v-if="status" class="appearance-status" role="status">{{ status }}</p>
  </section>
</template>
