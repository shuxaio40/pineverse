<script setup lang="ts">
import { computed, ref } from 'vue'
import InnerWorldMap from './InnerWorldMap.vue'
import CampusMap from './CampusMap.vue'
import Icon from './Icon.vue'
import SitePanel from './SitePanel.vue'

const layer = ref<'city' | 'campus' | '3d' | 'inner'>('city')
const showReference = ref(false)
const places = [
  { name: '城南区', x: 823, y: 362, icon: 'map', note: '青岚市的教育与居住片区，学校在青岚河南岸。', distance: '区中心约 3.2 km' },
  { name: '市中心', x: 905, y: 263, icon: 'map', note: '商业与金融中心，沿河主干道通往城南。', distance: '商圈约 6.8 km' },
  { name: '北城区', x: 813, y: 160, icon: 'book', note: '行政与文化片区，位于市中心北侧。' },
  { name: '东城区', x: 1132, y: 266, icon: 'map', note: '新兴商业及居住片区，靠近通往云镜湖的道路。' },
  { name: '老城区', x: 612, y: 240, icon: 'history', note: '保留青岚市历史街区和沿河老街。' },
  { name: '青岚山', x: 970, y: 78, icon: 'map', note: '云岚山脉靠近城区的一段，可沿登山步道观景。', distance: '约 4.6 km' },
  { name: '青岚站', x: 1207, y: 143, icon: 'map', note: '高铁和城际交通枢纽。', distance: '约 11.5 km' },
  { name: '云镜湖', x: 1390, y: 161, icon: 'cloud', note: '城区东北侧的湿地公园。', distance: '约 9.3 km' },
  { name: '滨江公园', x: 1230, y: 453, icon: 'map', note: '青岚河畔的公园，从学校出发可以沿河散步过去。', distance: '约 1.0 km' },
  { name: '青岚市职业技术学校', x: 931, y: 378, icon: 'pin', note: '位于城南区的公办中等职业学校，设有计算机、汽修等专业。' },
]
const school = [
  { name: '学生宿舍', x: 625, y: 657, icon: 'home', note: '同学们的住宿区，设有六人寝。' },
  { name: '运动场', x: 882, y: 658, icon: 'sparkles', note: '环形跑道和足球场，也是比赛与集会场地。' },
  { name: '食堂', x: 640, y: 745, icon: 'like', note: '学生用餐区，位于宿舍和教学区之间。' },
  { name: '图书馆', x: 778, y: 748, icon: 'book', note: '可以自习、借书，也可以在这里翻找校园旧资料。' },
  { name: '计算机教学楼', x: 460, y: 788, icon: 'book', note: '计算机一班所在的教学楼。' },
  { name: '汽修实训楼', x: 948, y: 813, icon: 'settings', note: '汽修班上实训课的地方。' },
  { name: '行政楼', x: 660, y: 862, icon: 'map', note: '校务办理和教师办公地点。' },
  { name: '校门', x: 659, y: 951, icon: 'arrow', note: '校门通往青岚河南岸的城市道路。' },
]
const cityCrop = { x: 282, y: 0, w: 1254, h: 566 }
const campusCrop = { x: 282, y: 578, w: 795, h: 420 }
const crop = computed(() => layer.value === 'city' ? cityCrop : campusCrop)
const markers = computed(() => layer.value === 'city' ? places : school)
const selected = ref(places[places.length - 1].name)
const current = computed(() => markers.value.find(place => place.name === selected.value))
const imageStyle = computed(() => ({
  width: 1536 / crop.value.w * 100 + '%',
  left: -crop.value.x / crop.value.w * 100 + '%',
  top: -crop.value.y / crop.value.h * 100 + '%',
}))
function pinStyle(x: number, y: number) {
  return { left: (x - crop.value.x) / crop.value.w * 100 + '%', top: (y - crop.value.y) / crop.value.h * 100 + '%' }
}
function switchLayer(next: typeof layer.value) {
  layer.value = next
  selected.value = next === 'city' ? places[places.length - 1].name : school[0].name
}
</script>

<template>
  <section class="qinglan-map panel">
    <h2><Icon name="map" /> 青岚地图</h2>
    <p class="muted">云岫省 · 青岚市 · 城南区</p>
    <nav class="toolbar" aria-label="地图视图">
      <button type="button" :aria-pressed="layer === 'city'" @click="switchLayer('city')"><Icon name="map" /> 青岚市</button>
      <button type="button" :aria-pressed="layer === 'campus'" @click="switchLayer('campus')"><Icon name="home" /> 校园平面</button>
      <button type="button" :aria-pressed="layer === 'inner'" @click="switchLayer('inner')"><Icon name="moon" /> 里世界</button>
      <button type="button" :aria-pressed="layer === '3d'" @click="switchLayer('3d')"><Icon name="relation" /> 三维校园</button>
    </nav>
    <CampusMap v-if="layer === '3d'" />
    <InnerWorldMap v-else-if="layer === 'inner'" />
    <template v-else>
      <button type="button" :aria-pressed="showReference" @click="showReference = !showReference">{{ showReference ? '查看新版底图' : '查看原设定图' }}</button>
      <figure v-if="!showReference" class="qinglan-clean-art" :class="{ 'is-campus': layer === 'campus' }">
        <img src="/qinglan-surface-map.webp" :alt="layer === 'city' ? '青岚市河谷与城南校区' : '青岚市职业技术学校俯瞰'">
      </figure>
      <div v-else class="qinglan-atlas" :style="{ aspectRatio: crop.w + ' / ' + crop.h }">
        <img src="/qinglan-atlas.png" :style="imageStyle" :alt="layer === 'city' ? '青岚市区域地图' : '青岚市职业技术学校校园平面图'">
        <button v-for="place in markers" :key="place.name" type="button" class="qinglan-pin"
          :style="pinStyle(place.x, place.y)" :aria-label="place.name" :aria-pressed="selected === place.name"
          @click="selected = place.name"><Icon name="pin" /></button>
      </div>
      <div class="toolbar qinglan-places" aria-label="地图地点">
        <button v-for="place in markers" :key="place.name" type="button" :aria-pressed="selected === place.name" @click="selected = place.name">
          <Icon :name="place.icon" /> {{ place.name }}
        </button>
      </div>
      <div v-if="current" class="qinglan-place" aria-live="polite">
        <h3>{{ current.name }}</h3>
        <p>{{ current.note }}</p>
        <p v-if="'distance' in current && current.distance" class="muted">距学校{{ current.distance }}</p>
        <button v-if="current.name === places[places.length - 1].name" type="button" @click="switchLayer('campus')">进入校园 <Icon name="arrow" /></button>
      </div>
      <details v-if="layer === 'city'">
        <summary>城市与气候</summary>
        <p>青岚市沿青岚河而建，北侧接云岚山脉。当地属亚热带季风气候，年均气温约 17–24 °C，夏季湿热多雨，冬季温和湿冷。</p>
      </details>
    </template>
    <details>
      <summary>站主添加的地点</summary>
      <SitePanel compact />
    </details>
  </section>
</template>
