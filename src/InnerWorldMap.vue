<script setup lang="ts">
import { computed, ref } from 'vue'
import Icon from './Icon.vue'

const places = [
  { name: '镜湖', icon: 'cloud', x: 19, y: 25, detail: '湖面倒映着表世界的天色，湖畔的路可以通往静水渡口。' },
  { name: '望星台', icon: 'star', x: 56, y: 11, detail: '立在远处山脊上的观测塔，也是辨认方向的地标。' },
  { name: '回声档案馆', icon: 'book', x: 89, y: 20, detail: '保存废弃校舍的回声与笔记。沿北岸石路可以抵达。' },
  { name: '静水渡口', icon: 'map', x: 60, y: 37, detail: '连接两岸的石道，前往档案馆和玻璃温室都可以从这里经过。' },
  { name: '玻璃温室', icon: 'sun', x: 91, y: 63, detail: '河湾南侧的温室，灯光透过玻璃照向岸边。' },
  { name: '折返校门', icon: 'home', x: 41, y: 78, detail: '里世界的入口与出口，从这里可以回到青岚校园。' },
]
const selected = ref(places[5].name)
const current = computed(() => places.find(place => place.name === selected.value) ?? places[5])
</script>

<template>
  <section class="inner-map" aria-labelledby="inner-map-title">
    <h3 id="inner-map-title"><Icon name="moon" /> 里世界 · 镜域青岚</h3>
    <div class="qinglan-atlas inner-map-art">
      <img src="/qinglan-inner-map.webp" alt="里世界镜域青岚，暮色中的河谷与校园">
      <button v-for="place in places" :key="place.name" type="button" class="qinglan-pin"
        :style="{ left: place.x + '%', top: place.y + '%' }" :aria-label="place.name"
        :aria-pressed="selected === place.name" @click="selected = place.name"><Icon :name="place.icon" /></button>
    </div>
    <div class="toolbar qinglan-places" aria-label="里世界地点">
      <button v-for="place in places" :key="place.name" type="button" :aria-pressed="selected === place.name" @click="selected = place.name">
        <Icon :name="place.icon" /> {{ place.name }}
      </button>
    </div>
    <div class="qinglan-place" aria-live="polite">
      <h4>{{ current.name }}</h4>
      <p>{{ current.detail }}</p>
    </div>
  </section>
</template>
