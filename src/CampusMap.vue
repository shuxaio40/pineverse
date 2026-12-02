<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { campusScene, type Box3 } from './campus'

type P3 = [number, number, number]
type Poly = { kind: 'poly'; key: string; pts: string; fill: string; depth: number; id: string; sel: boolean; xy: number[] }
type Ball = { kind: 'circle'; key: string; cx: number; cy: number; r: number; fill: string; depth: number }
type Item = Poly | Ball

const scene = campusScene
const CX = scene.center[0]
const CY = scene.center[1]
/* 固定视窗，旋转时不会“呼吸” */
const VIEW_W = 502
const VIEW_H = 418

const theta = ref(-32)
const phi = ref(55)
const zoom = ref(1)
const selected = ref('')
/* 窄屏时放大标签字号，否则看不清 */
const narrow = ref(false)
let media: MediaQueryList | null = null
const onChange = (event: MediaQueryListEvent) => { narrow.value = event.matches }
onMounted(() => {
  media = window.matchMedia('(max-width: 720px)')
  narrow.value = media.matches
  media.addEventListener('change', onChange)
})
onBeforeUnmount(() => media?.removeEventListener('change', onChange))
const labelSize = computed(() => (narrow.value ? 17 : 11.5) / zoom.value)
const current = computed(() => scene.buildings.find(box => box.id === selected.value && box.name))

const trig = computed(() => {
  const t = theta.value * Math.PI / 180
  const p = phi.value * Math.PI / 180
  return { ct: Math.cos(t), st: Math.sin(t), cp: Math.cos(p), sp: Math.sin(p) }
})

/* 正交投影：x 东、y 南、z 上 */
function project([x, y, z]: P3) {
  const { ct, st, cp, sp } = trig.value
  const px = x - CX
  const py = y - CY
  const X = px * ct - py * st
  const Y = px * st + py * ct
  const zh = z * 1.55
  return { x: X, y: Y * sp - zh * cp, depth: -Y * cp - zh * sp }
}

function facing(n: P3) {
  const { ct, st, cp, sp } = trig.value
  return (n[0] * st + n[1] * ct) * cp + n[2] * sp > 0
}

const LIGHT: P3 = [0.35, 0.55, 0.76]
function tone(n: P3, top: boolean) {
  const len = Math.hypot(n[0], n[1], n[2]) || 1
  const dot = Math.max(0, (n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]) / len)
  return top ? 0.88 + 0.12 * dot : 0.52 + 0.46 * Math.pow(dot, 1.5)
}

function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16)
  const r = Math.min(255, Math.round(((n >> 16) & 255) * k))
  const g = Math.min(255, Math.round(((n >> 8) & 255) * k))
  const b = Math.min(255, Math.round((n & 255) * k))
  return 'rgb(' + r + ',' + g + ',' + b + ')'
}

const FACES: { n: P3; top: boolean; pts: (b: Box3) => P3[] }[] = [
  { n: [0, 0, 1], top: true, pts: b => [[b.x, b.y, b.h], [b.x + b.w, b.y, b.h], [b.x + b.w, b.y + b.d, b.h], [b.x, b.y + b.d, b.h]] },
  { n: [0, -1, 0], top: false, pts: b => [[b.x, b.y, b.h], [b.x + b.w, b.y, b.h], [b.x + b.w, b.y, 0], [b.x, b.y, 0]] },
  { n: [0, 1, 0], top: false, pts: b => [[b.x, b.y + b.d, b.h], [b.x + b.w, b.y + b.d, b.h], [b.x + b.w, b.y + b.d, 0], [b.x, b.y + b.d, 0]] },
  { n: [-1, 0, 0], top: false, pts: b => [[b.x, b.y, b.h], [b.x, b.y + b.d, b.h], [b.x, b.y + b.d, 0], [b.x, b.y, 0]] },
  { n: [1, 0, 0], top: false, pts: b => [[b.x + b.w, b.y, b.h], [b.x + b.w, b.y + b.d, b.h], [b.x + b.w, b.y + b.d, 0], [b.x + b.w, b.y, 0]] },
]

function makePoly(points: P3[], fill: string, key: string, id: string, sel: boolean): Poly {
  let depth = 0
  const xy: number[] = []
  const parts: string[] = []
  for (const point of points) {
    const q = project(point)
    depth += q.depth
    xy.push(q.x, q.y)
    parts.push(q.x.toFixed(1) + ',' + q.y.toFixed(1))
  }
  return { kind: 'poly', key, pts: parts.join(' '), fill, depth: depth / points.length, id, sel, xy }
}

function addBox(out: Item[], box: Box3, key: string) {
  const sel = !!box.id && box.id === selected.value
  FACES.forEach((face, i) => {
    if (!facing(face.n)) return
    const color = face.top ? box.roof ?? box.color : box.color
    out.push(makePoly(face.pts(box), shade(color, tone(face.n, face.top)), key + '-' + i, box.id ?? '', sel))
  })
}

/* 墙面窗格：给有名字的楼加几排窗，避免看起来像积木 */
const WINDOW = '#7fa6b8'
function addWindows(out: Item[], box: Box3, key: string) {
  if (box.h < 10 || !box.name) return
  const floors = Math.min(5, Math.floor((box.h - 7) / 5.4))
  if (floors <= 0) return
  const faces: { n: P3; base: (z: number, a: number) => P3; alongX: boolean }[] = [
    { n: [0, 1, 0], alongX: true, base: (z, a) => [a, box.y + box.d + .22, z] },
    { n: [0, -1, 0], alongX: true, base: (z, a) => [a, box.y - .22, z] },
    { n: [1, 0, 0], alongX: false, base: (z, a) => [box.x + box.w + .22, a, z] },
    { n: [-1, 0, 0], alongX: false, base: (z, a) => [box.x - .22, a, z] },
  ]
  for (const [fi, face] of faces.entries()) {
    if (!facing(face.n)) continue
    const span = face.alongX ? box.w : box.d
    const light = shade(WINDOW, tone(face.n, false) + .34)
    for (let f = 0; f < floors; f++) {
      const z = 5.8 + f * 5.4
      for (let offset = 3.6; offset + 5.2 <= span - 2.4; offset += 8.6) {
        const a = (face.alongX ? box.x : box.y) + offset
        const poly = makePoly([
          face.base(z, a),
          face.base(z, a + 5.2),
          face.base(z + 3.3, a + 5.2),
          face.base(z + 3.3, a),
        ], light, key + '-w' + fi + '-' + f + '-' + Math.round(offset), box.id ?? '', false)
        poly.depth -= .07
        out.push(poly)
      }
    }
  }
}

/* 底图：草地 → 铺装 → 操场，按顺序叠加 */
const baseLayers = computed<Poly[]>(() => {
  const out: Poly[] = []
  addBox(out, scene.ground, 'ground')
  scene.flats.forEach((flat, i) => addBox(out, flat, flat.id ?? 'flat' + i))
  scene.ellipses.forEach((ellipse, i) => {
    const ring: P3[] = []
    for (let k = 0; k < 64; k++) {
      const a = k / 64 * Math.PI * 2
      ring.push([ellipse.cx + Math.cos(a) * ellipse.rx, ellipse.cy + Math.sin(a) * ellipse.ry, ellipse.z])
    }
    out.push(makePoly(ring, ellipse.color, 'ring' + i, '', false))
  })
  return out
})

/* 落在地面上的影子，让楼“站”在场地里 */
const shadowLayers = computed<Poly[]>(() => {
  const out: Poly[] = []
  for (const box of scene.buildings) {
    if (!box.name) continue
    const dx = -0.46 * box.h
    const dy = -0.62 * box.h
    const z = 3.3
    out.push(makePoly([
      [box.x + dx, box.y + dy, z],
      [box.x + box.w + dx, box.y + dy, z],
      [box.x + box.w, box.y + box.d, z],
      [box.x, box.y + box.d, z],
    ], 'rgba(58, 74, 46, .17)', 'shadow-' + box.id, '', false))
  }
  for (const [i, tree] of scene.trees.entries()) {
    const ring: P3[] = []
    for (let k = 0; k < 18; k++) {
      const a = k / 18 * Math.PI * 2
      ring.push([tree.x - 1.6 + Math.cos(a) * tree.r * .95, tree.y - 2.4 + Math.sin(a) * tree.r * .7, 3.35])
    }
    out.push(makePoly(ring, 'rgba(58, 74, 46, .16)', 'tree-shadow' + i, '', false))
  }
  return out
})

/* 立体层：以“整栋楼”为单位排序，组内始终先墙后窗 */
const bodyItems = computed<Item[]>(() => {
  const groups: { depth: number; items: Item[] }[] = []
  scene.buildings.forEach((box, i) => {
    const key = box.id ?? 'bld' + i
    const items: Item[] = []
    addBox(items, box, key)
    addWindows(items, box, key)
    groups.push({ depth: project([box.x + box.w / 2, box.y + box.d / 2, box.h / 2]).depth, items })
  })
  scene.trees.forEach((tree, i) => {
    const items: Item[] = []
    addBox(items, { x: tree.x - 1.1, y: tree.y - 1.1, w: 2.2, d: 2.2, h: 7, color: '#94745a' }, 'trunk' + i)
    const top = project([tree.x, tree.y, 9.4])
    items.push({ kind: 'circle', key: 'canopy' + i, cx: top.x, cy: top.y, r: tree.r, fill: shade(tree.color, .84), depth: top.depth })
    items.push({ kind: 'circle', key: 'canopy-hi' + i, cx: top.x - tree.r * .24, cy: top.y - tree.r * .28, r: tree.r * .6, fill: shade(tree.color, 1.1), depth: top.depth - .02 })
    groups.push({ depth: top.depth, items })
  })
  return groups.sort((a, b) => b.depth - a.depth).flatMap(group => group.items)
})

const labels = computed(() => scene.buildings.filter(box => box.name && box.label !== false).map(box => {
  const point = project([box.x + box.w / 2, box.y + box.d / 2, box.h + 3.4])
  return { key: box.id, x: point.x, y: point.y, text: box.name as string }
}))

const viewBox = computed(() => {
  const w = VIEW_W / zoom.value
  const h = VIEW_H / zoom.value
  return `${-w / 2} ${-h / 2} ${w} ${h}`
})

/* ---------- 交互 ---------- */
const stage = ref<HTMLDivElement>()
let drag: { x: number; y: number; t: number; p: number } | null = null
let moved = false

function down(event: PointerEvent) {
  drag = { x: event.clientX, y: event.clientY, t: theta.value, p: phi.value }
  moved = false
  stage.value?.setPointerCapture(event.pointerId)
}
function move(event: PointerEvent) {
  if (!drag) return
  const dx = event.clientX - drag.x
  const dy = event.clientY - drag.y
  if (Math.abs(dx) + Math.abs(dy) > 5) moved = true
  theta.value = drag.t + dx * 0.36
  phi.value = Math.min(78, Math.max(26, drag.p + dy * 0.28))
}
function up(event: PointerEvent) {
  drag = null
  if (stage.value?.hasPointerCapture(event.pointerId)) stage.value.releasePointerCapture(event.pointerId)
}
function wheel(event: WheelEvent) {
  zoom.value = Math.min(2.4, Math.max(.62, zoom.value - Math.sign(event.deltaY) * .12))
}
function pick(id?: string) {
  if (moved || !id) return
  selected.value = selected.value === id ? '' : id
}
function reset() {
  theta.value = -32
  phi.value = 55
  zoom.value = 1
  selected.value = ''
}
function lookDown() {
  theta.value = -32
  phi.value = 76
  zoom.value = 1
}
</script>

<template>
  <section class="c3" aria-label="青岚职业技术学校三维校园地图">
    <div class="c3-head">
      <div>
        <h3>{{ scene.title }}</h3>
        <p>{{ scene.subtitle }}</p>
      </div>
      <div class="c3-tools">
        <button type="button" title="回到默认视角" @click="reset">复位</button>
        <button type="button" title="从上往下看校园总平面" @click="lookDown">俯视</button>
        <span class="c3-zoom">{{ Math.round(zoom * 100) }}%</span>
      </div>
    </div>

    <div ref="stage" class="c3-stage"
         @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @pointerleave="up"
         @wheel.prevent="wheel">
      <svg class="c3-svg" :viewBox="viewBox" preserveAspectRatio="xMidYMid meet">
        <polygon v-for="layer in baseLayers" :key="layer.key" :points="layer.pts" :fill="layer.fill" />
        <polygon v-for="layer in shadowLayers" :key="layer.key" :points="layer.pts" :fill="layer.fill" />
        <template v-for="item in bodyItems" :key="item.key">
          <circle v-if="item.kind === 'circle'" :cx="item.cx" :cy="item.cy" :r="item.r" :fill="item.fill" />
          <polygon v-else :points="item.pts" :fill="item.fill"
                   :class="['c3-face', { sel: item.sel, hit: item.id }]"
                   @click="pick(item.id)" />
        </template>
        <g class="c3-labels">
          <text v-for="label in labels" :key="label.key" :x="label.x" :y="label.y" :font-size="labelSize"
                text-anchor="middle">{{ label.text }}</text>
        </g>
      </svg>

      <p class="c3-hint">拖动旋转 · 滚轮缩放 · 点建筑看说明</p>

      <div v-if="current" class="c3-card">
        <div class="c3-card-head">
          <h4>{{ current.name }}</h4>
          <button type="button" aria-label="关闭" @click="selected = ''">×</button>
        </div>
        <p class="c3-card-desc">{{ current.desc }}</p>
        <p v-if="current.meta" class="c3-card-meta">{{ current.meta }}</p>
      </div>
    </div>
  </section>
</template>
