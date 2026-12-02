<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { json, request } from './request'
import Icon from './Icon.vue'
defineProps<{ admin?: boolean; compact?: boolean }>()
type Place = { name: string; x: number; y: number; note: string }
type Site = { title: string; theme: string; registration: boolean; reactions: boolean; comments: boolean; map: string }
const site = ref<Site>()
const places = ref<Place[]>([])
const selected = ref<number>()
const status = ref('')
const busy = ref(false)
onMounted(async () => {
  try { site.value = await request<Site>('/api/site'); places.value = JSON.parse(site.value.map) }
  catch { status.value = '无法读取站点设置' }
})
function selectOnMap(event: MouseEvent) {
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
  return { x: Math.round(Math.max(0, Math.min(100, 100 * (event.clientX - box.left) / box.width))),
    y: Math.round(Math.max(0, Math.min(100, 100 * (event.clientY - box.top) / box.height))) }
}
function addPlace(event?: MouseEvent) {
  if (places.value.length >= 50) return
  places.value.push({ name: '', note: '', ...(event ? selectOnMap(event) : { x: 50, y: 50 }) })
  selected.value = places.value.length - 1
}
async function save() {
  if (!site.value || busy.value) return
  busy.value = true
  try {
    await request('/api/admin/site', json('PUT', { ...site.value, map: JSON.stringify(places.value) }))
    status.value = '设置和地图已保存'
  } catch (error) { status.value = (error as Error).message }
  finally { busy.value = false }
}
</script>
<template>
  <section class="panel world-panel">
    <h2 v-if="!compact"><Icon name="map" /> {{ admin ? '站点设置与校园地图' : '互动校园地图' }}</h2>
    <p v-if="status" role="status">{{ status }}</p>
    <form v-if="admin && site" class="editor" @submit.prevent="save">
      <fieldset :disabled="busy">
        <label>站点名称<input v-model.trim="site.title" maxlength="80" required></label>
        <label>默认主题<select v-model="site.theme"><option value="system">跟随系统</option><option value="light">浅色</option><option value="dark">深色</option></select></label>
        <label class="check"><input v-model="site.registration" type="checkbox">允许访客注册</label>
        <label class="check"><input v-model="site.reactions" type="checkbox">允许登录访客收藏、点赞、评分</label>
        <label class="check"><input v-model="site.comments" type="checkbox">允许登录访客提交留言</label>
        <h3>校园地图地点</h3>
        <p>点击图中的空白区域添加地点，也可以使用坐标调整位置。</p>
        <button type="button" :disabled="places.length >= 50" @click="addPlace()">添加地点</button>
        <div v-for="(place, i) in places" :key="i" class="panel map-editor">
          <label>地点名称<input v-model.trim="place.name" maxlength="80" required></label>
          <label>说明<textarea v-model="place.note" maxlength="500"></textarea></label>
          <label>横向位置<input v-model.number="place.x" type="range" min="0" max="100"></label>
          <label>纵向位置<input v-model.number="place.y" type="range" min="0" max="100"></label>
          <button type="button" @click="places.splice(i, 1); selected = undefined">移除地点</button>
        </div>
        <button class="primary">保存设置和地图</button>
      </fieldset>
    </form>
    <p v-if="!places.length && !admin">暂无地图地点。</p>
    <div v-if="admin || places.length" class="campus-map" @click.self="admin && addPlace($event)">
      <button v-for="(place, i) in places" :key="i" class="map-pin" type="button"
              :style="{ left: place.x + '%', top: place.y + '%' }"
              :aria-pressed="selected === i" @click="selected = i">{{ place.name || '新地点' }}</button>
    </div>
    <div v-if="selected !== undefined && places[selected]" class="panel" aria-live="polite">
      <strong>{{ places[selected].name || '新地点' }}</strong>
      <p class="biography">{{ places[selected].note }}</p>
    </div>
  </section>
</template>
