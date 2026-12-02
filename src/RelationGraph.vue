<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Avatar from './Avatar.vue'
import Icon from './Icon.vue'
import { json, request } from './request'

type Person = { id: string; name: string }
type Relation = { id: string; from: Person; to: Person; label: string; directed: boolean }
const props = defineProps<{ edges: Relation[]; admin?: boolean; revision?: number; characters?: Person[] }>()
const emit = defineEmits<{ updated: [Relation[]] }>()

/* ---------- 管理端编辑 ---------- */
const form = ref({ id: '', fromId: '', toId: '', label: '', directed: false })
const feedback = ref('')
const busy = ref(false)
function edit(edge?: Relation) {
  form.value = edge ? { id: edge.id, fromId: edge.from.id, toId: edge.to.id, label: edge.label, directed: edge.directed }
    : { id: '', fromId: '', toId: '', label: '', directed: false }
}
async function change(remove = false) {
  if (busy.value) return
  const { id, ...data } = form.value
  if (remove && (!id || !window.confirm('删除这条关系？'))) return
  busy.value = true
  feedback.value = ''
  try {
    const base = '/api/admin/relations'
    await request(base + (id ? '/' + id : ''), remove ? { method: 'DELETE' } : json(id ? 'PUT' : 'POST', data))
    emit('updated', await request<Relation[]>(base))
    edit()
    feedback.value = remove ? '关系已删除' : '关系已保存'
  } catch (error) { feedback.value = (error as Error).message }
  finally { busy.value = false }
}
const filter = ref('')
const visible = computed(() => props.edges.filter(({ from, to }) =>
  !filter.value || from.id === filter.value || to.id === filter.value))

/* ---------- 星图：画布跟着容器铺满，坐标随窗口大小重算 ---------- */
const box = ref({ w: 960, h: 620 })
const W = computed(() => box.value.w)
const H = computed(() => box.value.h)
const CX = computed(() => box.value.w / 2)
const CY = computed(() => box.value.h / 2)
const viewport = ref<HTMLElement>()
let observer: ResizeObserver | undefined
function measure() {
  const el = viewport.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  if (!rect.width || !rect.height) return
  box.value = { w: Math.round(rect.width), h: Math.round(rect.height) }
}
onMounted(() => {
  measure()
  if (typeof ResizeObserver !== 'undefined' && viewport.value) {
    observer = new ResizeObserver(measure)
    observer.observe(viewport.value)
  }
  window.addEventListener('resize', measure)
})
onBeforeUnmount(() => {
  observer?.disconnect()
  window.removeEventListener('resize', measure)
})
const zoom = ref(1)
const centerId = ref('')
const search = ref('')
const history = ref<string[]>([])
const canGoBack = computed(() => history.value.length > 0)

const people = computed(() => [...new Map(props.edges.flatMap(({ from, to }) =>
  [[from.id, from] as const, [to.id, to] as const])).values()])
const centerPerson = computed(() => people.value.find(p => p.id === centerId.value))

const neighbors = computed(() => {
  const id = centerId.value
  if (!id) return [] as { edge: Relation; person: Person; outward: boolean }[]
  const seen = new Set<string>()
  return props.edges.filter(edge => edge.from.id === id || edge.to.id === id).filter(edge => {
    const other = edge.from.id === id ? edge.to.id : edge.from.id
    if (seen.has(other)) return false
    seen.add(other)
    return true
  }).map(edge => ({
    edge,
    person: edge.from.id === id ? edge.to : edge.from,
    outward: edge.from.id === id,
  }))
})
const placed = computed(() => {
  const list = neighbors.value
  const count = list.length
  const radiusX = Math.min(box.value.w * .33, count <= 2 ? 300 : 420)
  const radiusY = Math.min(box.value.h * .3, count <= 2 ? 190 : 250)
  return list.map((item, i) => {
    const angle = count === 1 ? -Math.PI / 2 : -Math.PI / 2 + i * 2 * Math.PI / count
    return {
      ...item,
      x: Math.round(CX.value + radiusX * Math.cos(angle)),
      y: Math.round(CY.value + radiusY * Math.sin(angle)),
    }
  })
})
function chooseDefault() {
  const songzi = people.value.find(p => p.name === '松子')
  if (songzi) return songzi.id
  const counts = new Map<string, number>()
  props.edges.forEach(edge => {
    counts.set(edge.from.id, (counts.get(edge.from.id) ?? 0) + 1)
    counts.set(edge.to.id, (counts.get(edge.to.id) ?? 0) + 1)
  })
  let best = ''
  let max = -1
  counts.forEach((count, id) => { if (count > max) { max = count; best = id } })
  return best
}
watch(() => props.edges, () => {
  if (!centerId.value || !people.value.some(p => p.id === centerId.value)) {
    centerId.value = chooseDefault()
    history.value = []
  }
}, { immediate: true })

const pulse = ref(0)
function focus(person: Person) {
  if (person.id === centerId.value) return
  history.value.push(centerId.value)
  centerId.value = person.id
  pulse.value++
}
function goBack() {
  const previous = history.value.pop()
  if (previous) centerId.value = previous
}
const matches = computed(() => {
  const query = search.value.trim().toLowerCase()
  if (!query) return [] as Person[]
  return people.value.filter(p => p.name.toLowerCase().includes(query)).slice(0, 8)
})
function pick(person?: Person) {
  if (!person) return
  focus(person)
  search.value = ''
}
function setZoom(value: number) { zoom.value = Math.max(.55, Math.min(1.8, Math.round(value * 100) / 100)) }
function onWheel(event: WheelEvent) { setZoom(zoom.value - Math.sign(event.deltaY) * .1) }


const stars = computed(() => {
  const list = [] as { x: number; y: number; r: number; opacity: number; delay: number }[]
  const count = Math.round(box.value.w * box.value.h / 6800)
  for (let i = 0; i < count; i++) {
    const seed = Math.sin(i * 12.9898) * 43758.5453
    const rand = seed - Math.floor(seed)
    const seed2 = Math.sin((i + 7) * 78.233) * 12345.678
    const rand2 = seed2 - Math.floor(seed2)
    list.push({
      x: Math.round(rand * box.value.w),
      y: Math.round(rand2 * box.value.h),
      r: i % 11 === 0 ? 1.7 : i % 4 === 0 ? 1.1 : .7,
      opacity: .2 + (i % 5) * .14,
      delay: Math.round((i % 13) * 340),
    })
  }
  return list
})
/* 流星：长短、角度、速度都错开，才不会像一排整齐的刻度线 */
const streaks = computed(() => Array.from({ length: 11 }, (_, i) => {
  const seed = Math.sin((i + 2) * 91.7) * 5173.31
  const jitter = seed - Math.floor(seed)
  return {
    id: i,
    top: Math.round(-10 + (i * 13.7) % 86),
    left: Math.round(-16 + (i * 31.3) % 96),
    length: (i === 3 || i === 8 ? 210 : 76) + (i % 4) * 34 + Math.round(jitter * 46),
    angle: 14 + (i % 4) * 6 + Math.round(jitter * 4),
    /* 负延迟：一进页面就已经在飞，不会留下静止的横线 */
    delay: -Math.round((i * 2.7 + jitter * 2.2) * 10) / 10,
    duration: 6.5 + (i % 5) * 2.1,
    opacity: .42 + (i % 3) * .16,
    big: i === 3 || i === 8,
  }
}))
</script>

<template>
  <section class="panel relation-panel" :class="{ 'star-full-panel': !admin && edges.length }" aria-label="人际关系星图">
    <div class="section-heading">
      <h2><Icon name="relation" /> {{ admin ? '关系网' : '人际关系星图' }}</h2>
      <div v-if="!admin && people.length" class="star-tools">
        <button type="button" class="star-back" title="返回上一个角色" :disabled="!canGoBack" @click="goBack"><Icon name="back" /> 返回</button>
        <label class="star-search">
          <Icon name="search" />
          <input v-model="search" type="search" placeholder="搜索角色" aria-label="搜索角色"
                 @keydown.enter.prevent="pick(matches[0])">
          <button v-if="search" type="button" aria-label="清除搜索" @click="search = ''">×</button>
          <ul v-if="matches.length" class="star-suggest">
            <li v-for="person in matches" :key="person.id"><button type="button" @click="pick(person)">{{ person.name }}</button></li>
          </ul>
        </label>
        <div class="star-zoom" role="group" aria-label="缩放">
          <button type="button" title="缩小" :disabled="zoom <= .55" @click="setZoom(zoom - .15)">−</button>
          <span>{{ Math.round(zoom * 100) }}%</span>
          <button type="button" title="放大" :disabled="zoom >= 1.8" @click="setZoom(zoom + .15)">+</button>
          <button type="button" title="重置缩放" @click="zoom = 1">重置</button>
        </div>
      </div>
      <label v-if="admin && people.length" class="star-filter">查看角色
        <select v-model="filter">
          <option value="">全部角色</option>
          <option v-for="person in people" :key="person.id" :value="person.id">{{ person.name }}</option>
        </select>
      </label>
    </div>
    <form v-if="admin" class="editor relation-editor" @submit.prevent="change()">
      <fieldset :disabled="busy">
        <legend>{{ form.id ? '编辑关系' : '添加关系' }}</legend>
        <label>起点角色<select v-model="form.fromId" required>
          <option value="">请选择</option><option v-for="p in characters" :key="p.id" :value="p.id">{{ p.name }}</option>
        </select></label>
        <label>终点角色<select v-model="form.toId" required>
          <option value="">请选择</option><option v-for="p in characters" :key="p.id" :value="p.id">{{ p.name }}</option>
        </select></label>
        <label>关系名称<input v-model.trim="form.label" maxlength="50" required></label>
        <label class="check"><input v-model="form.directed" type="checkbox">从起点指向终点</label>
        <div class="toolbar">
          <button class="primary">保存关系</button>
          <button v-if="form.id" type="button" @click="edit()">取消编辑</button>
          <button v-if="form.id" type="button" @click="change(true)">删除关系</button>
        </div>
      </fieldset>
    </form>
    <p v-if="feedback" role="status">{{ feedback }}</p>

    <p v-if="!edges.length" class="star-empty">{{ admin ? '还没有可显示的关系。' : '暂无公开关系。' }}</p>
    <div v-else-if="!admin" ref="viewport" class="star-viewport star-full" :class="{ tight: zoom < .85 }" @wheel.prevent="onWheel">
      <!-- 星空铺在视口这一层，不跟着画布一起缩放：缩小到 55% 也不会露出一块底色 -->
      <div class="star-sky" aria-hidden="true">
        <span v-for="(star, i) in stars" :key="i" class="star-dot" :style="{
          left: (star.x / W * 100) + '%', top: (star.y / H * 100) + '%', width: star.r * 2 + 'px',
          height: star.r * 2 + 'px', opacity: star.opacity, animationDelay: star.delay + 'ms',
        }"></span>
        <i v-for="streak in streaks" :key="'s' + streak.id" class="star-streak" :class="{ big: streak.big }" :style="{
          top: streak.top + '%', left: streak.left + '%', width: streak.length + 'px',
          opacity: streak.opacity, animationDelay: streak.delay + 's', animationDuration: streak.duration + 's',
          '--a': streak.angle + 'deg',
        }"></i>
        <span class="star-nebula" aria-hidden="true"></span>
      </div>
      <div class="star-canvas" :style="{ transform: 'scale(' + zoom + ')' }">
        <svg class="star-lines" :viewBox="'0 0 ' + W + ' ' + H" aria-hidden="true">
          <defs>
            <marker id="rel-arrow" markerWidth="9" markerHeight="9" refX="7" refY="4.5" orient="auto" markerUnits="strokeWidth">
              <path d="M0,0 L9,4.5 L0,9 z" fill="#eec98a" />
            </marker>
            <marker id="rel-arrow-in" markerWidth="9" markerHeight="9" refX="2" refY="4.5" orient="auto" markerUnits="strokeWidth">
              <path d="M9,0 L0,4.5 L9,9 z" fill="#eec98a" />
            </marker>
          </defs>
          <g :key="centerId + '-' + pulse" class="star-links">
            <g v-for="node in placed" :key="node.edge.id">
              <line :x1="CX" :y1="CY" :x2="node.x" :y2="node.y"
                    :class="['star-line', { directed: node.edge.directed }]"
                    :marker-end="node.edge.directed && node.outward ? 'url(#rel-arrow)' : undefined"
                    :marker-start="node.edge.directed && !node.outward ? 'url(#rel-arrow-in)' : undefined" />
              <text :x="(CX + node.x) / 2" :y="(CY + node.y) / 2 - 7" class="star-label">{{ node.edge.label }}</text>
            </g>
          </g>
        </svg>
        <button type="button" class="star-node star-center" :style="{ left: CX + 'px', top: CY + 'px' }"
                :title="centerPerson?.name + '：当前中心'">
          <span class="star-avatar"><Avatar :name="centerPerson?.name || '?'" :id="centerPerson?.id" :revision="revision" /></span>
          <strong>{{ centerPerson?.name }}</strong>
          <small>{{ neighbors.length }} 段关系</small>
        </button>
        <button v-for="node in placed" :key="node.person.id" type="button" class="star-node star-neighbor"
                :style="{ left: node.x + 'px', top: node.y + 'px' }"
                :title="'查看 ' + node.person.name + ' 的关系'" @click="focus(node.person)">
          <span class="star-avatar"><Avatar :name="node.person.name" :id="node.person.id" :revision="revision" /></span>
          <strong>{{ node.person.name }}</strong>
        </button>
      </div>
      <p class="star-float-hint" aria-hidden="true"><Icon name="relation" /> 点任意头像，星图会移到 TA 的关系网</p>
    </div>
    <template v-else-if="edges.length">
      <p class="star-hint"><Icon name="relation" /> 点击头像切换中心角色，滚轮缩放，右侧下拉筛选关系。</p>
      <ul class="relation-list">
        <li v-for="{ id, from, to, label, directed } in visible" :key="id">
          <span class="relation-person"><Avatar :name="from.name" :id="from.id" :admin="true" :revision="revision" />{{ from.name }}</span>
          <span class="relation-line" :class="{ directed }"><button type="button" @click="edit({ id, from, to, label, directed })">{{ label }}</button></span>
          <span class="relation-person"><Avatar :name="to.name" :id="to.id" :admin="true" :revision="revision" />{{ to.name }}</span>
        </li>
      </ul>
    </template>

  </section>
</template>
