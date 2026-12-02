<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

/* 首页主视觉：一扇望向宇宙的圆窗 —— 中间是太阳，六颗行星沿着自己的轨道飞。
   鼠标移过时整组星体会跟着轻轻倾斜，星尘反向偏移，做出一点纵深。 */
const host = ref<HTMLElement>()
let landing: HTMLElement | null = null
let timer = 0

/* 星尘：位置用固定种子算，每次刷新都一样，不会乱跳 */
const stars = computed(() => Array.from({ length: 86 }, (_, i) => {
  const a = Math.sin((i + 1) * 12.9898) * 43758.5453
  const b = Math.sin((i + 1) * 78.233) * 12345.678
  const c = Math.sin((i + 3) * 31.17) * 9182.11
  const fx = a - Math.floor(a)
  const fy = b - Math.floor(b)
  const fc = c - Math.floor(c)
  const angle = fx * Math.PI * 2
  const radius = Math.sqrt(fy) * 296
  return {
    x: Math.round(320 + Math.cos(angle) * radius),
    y: Math.round(320 + Math.sin(angle) * radius),
    r: i % 19 === 0 ? 1.8 : i % 7 === 0 ? 1.25 : .8,
    o: .22 + fc * .62,
    tw: 3 + fc * 4,
    delay: Math.round(fc * 40) / 10,
  }
}))

function onMove(event: PointerEvent) {
  if (!landing || !host.value) return
  const rect = landing.getBoundingClientRect()
  const nx = (event.clientX - rect.left) / rect.width
  const ny = (event.clientY - rect.top) / rect.height
  host.value.style.setProperty('--sys-rx', ((ny - .5) * -13).toFixed(2) + 'deg')
  host.value.style.setProperty('--sys-ry', ((nx - .5) * 15).toFixed(2) + 'deg')
  host.value.style.setProperty('--sys-px', ((nx - .5) * -14).toFixed(2) + 'px')
  host.value.style.setProperty('--sys-py', ((ny - .5) * -14).toFixed(2) + 'px')
  host.value.style.setProperty('--sys-lx', (nx * 100).toFixed(1) + '%')
  host.value.style.setProperty('--sys-ly', (ny * 100).toFixed(1) + '%')
  host.value.classList.add('is-live')
}
function reset() {
  if (!host.value) return
  host.value.style.setProperty('--sys-rx', '0deg')
  host.value.style.setProperty('--sys-ry', '0deg')
  host.value.style.setProperty('--sys-px', '0px')
  host.value.style.setProperty('--sys-py', '0px')
  host.value.style.setProperty('--sys-lx', '46%')
  host.value.style.setProperty('--sys-ly', '42%')
  host.value.classList.remove('is-live')
}
/* 点一下把公转速度拨快一会儿，再慢慢回到常态 */
function boost() {
  if (!host.value) return
  host.value.classList.add('is-fast')
  window.clearTimeout(timer)
  timer = window.setTimeout(() => host.value?.classList.remove('is-fast'), 2400)
}

onMounted(() => {
  landing = (host.value?.closest('.landing') as HTMLElement | null) ?? null
  landing?.addEventListener('pointermove', onMove)
  landing?.addEventListener('pointerleave', reset)
  landing?.addEventListener('pointerdown', boost)
})
onBeforeUnmount(() => {
  landing?.removeEventListener('pointermove', onMove)
  landing?.removeEventListener('pointerleave', reset)
  landing?.removeEventListener('pointerdown', boost)
  window.clearTimeout(timer)
})
</script>

<template>
  <div ref="host" class="solar" aria-hidden="true">
    <div class="solar-tilt">
      <svg class="solar-art" viewBox="0 0 640 640" focusable="false">
        <defs>
          <radialGradient id="cosmos" cx="50%" cy="46%" r="52%">
            <stop offset="0%" class="cosmos-a" />
            <stop offset="52%" class="cosmos-b" />
            <stop offset="74%" class="cosmos-c" />
            <stop offset="90%" class="cosmos-d" />
            <stop offset="100%" class="cosmos-e" />
          </radialGradient>
          <radialGradient id="sun-core" cx="42%" cy="38%" r="70%">
            <stop offset="0%" stop-color="#fff6d8" />
            <stop offset="42%" stop-color="#ffd777" />
            <stop offset="78%" stop-color="#ffab4a" />
            <stop offset="100%" stop-color="#f4802f" />
          </radialGradient>
          <radialGradient id="sun-glow">
            <stop offset="0%" stop-color="#ffd27a" stop-opacity=".55" />
            <stop offset="42%" stop-color="#ffb35a" stop-opacity=".22" />
            <stop offset="100%" stop-color="#ff9a45" stop-opacity="0" />
          </radialGradient>
          <radialGradient id="pl-mercury" cx="34%" cy="30%" r="76%">
            <stop offset="0%" stop-color="#e3d4c2" />
            <stop offset="70%" stop-color="#b6a08c" />
            <stop offset="100%" stop-color="#7d6a5a" />
          </radialGradient>
          <radialGradient id="pl-venus" cx="34%" cy="30%" r="76%">
            <stop offset="0%" stop-color="#fdf0cf" />
            <stop offset="66%" stop-color="#efd09b" />
            <stop offset="100%" stop-color="#bd9659" />
          </radialGradient>
          <radialGradient id="pl-earth" cx="32%" cy="28%" r="78%">
            <stop offset="0%" stop-color="#9fe0ff" />
            <stop offset="52%" stop-color="#4aa8e6" />
            <stop offset="100%" stop-color="#1c5f9a" />
          </radialGradient>
          <radialGradient id="pl-mars" cx="34%" cy="30%" r="76%">
            <stop offset="0%" stop-color="#f3a985" />
            <stop offset="64%" stop-color="#d9764f" />
            <stop offset="100%" stop-color="#8f4227" />
          </radialGradient>
          <radialGradient id="pl-jupiter" cx="32%" cy="28%" r="80%">
            <stop offset="0%" stop-color="#f7e2bd" />
            <stop offset="60%" stop-color="#dfb985" />
            <stop offset="100%" stop-color="#a37a4c" />
          </radialGradient>
          <radialGradient id="pl-saturn" cx="32%" cy="28%" r="80%">
            <stop offset="0%" stop-color="#fbeecb" />
            <stop offset="62%" stop-color="#e7cd97" />
            <stop offset="100%" stop-color="#ad8f5c" />
          </radialGradient>
          <filter id="sun-bloom" x="-80%" y="-80%" width="260%" height="260%">
            <feGaussianBlur stdDeviation="16" />
          </filter>
          <filter id="planet-soft" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="1.4" />
          </filter>
          <clipPath id="cosmos-clip"><circle cx="320" cy="320" r="298" /></clipPath>
        </defs>

        <!-- 宇宙圆窗 -->
        <circle cx="320" cy="320" r="298" fill="url(#cosmos)" />
        <circle class="solar-rim" cx="320" cy="320" r="298" fill="none" />

        <g clip-path="url(#cosmos-clip)">
          <!-- 星尘 -->
          <g class="solar-dust">
            <circle v-for="(star, i) in stars" :key="i" class="solar-star" :cx="star.x" :cy="star.y" :r="star.r"
                    :style="{ fillOpacity: star.o, animationDuration: star.tw + 's', animationDelay: star.delay + 's' }" />
          </g>

          <!-- 银河：一道斜着的淡光，让背景不那么空 -->
          <ellipse class="solar-milky" cx="320" cy="320" rx="300" ry="86" transform="rotate(-24 320 320)" />

          <!-- 轨道 -->
          <g class="solar-rings">
            <circle cx="320" cy="320" r="82" />
            <circle cx="320" cy="320" r="112" />
            <circle cx="320" cy="320" r="146" />
            <circle cx="320" cy="320" r="182" />
            <circle cx="320" cy="320" r="222" />
            <circle cx="320" cy="320" r="262" />
          </g>

          <!-- 太阳 -->
          <g class="solar-sun">
            <circle cx="320" cy="320" r="112" fill="url(#sun-glow)" filter="url(#sun-bloom)" />
            <circle class="solar-corona" cx="320" cy="320" r="46" fill="url(#sun-glow)" />
            <circle cx="320" cy="320" r="29" fill="url(#sun-core)" />
            <circle class="solar-sun-rim" cx="320" cy="320" r="29" fill="none" />
          </g>

          <!-- 行星轨道：每颗一个旋转组，时长不同就错开了 -->
          <g class="solar-path p1">
            <circle cx="402" cy="320" r="4.6" fill="url(#pl-mercury)" />
          </g>
          <g class="solar-path p2">
            <circle cx="432" cy="320" r="6" fill="url(#pl-venus)" />
          </g>
          <g class="solar-path p3">
            <g class="earth">
              <circle cx="466" cy="320" r="7.4" fill="url(#pl-earth)" />
              <path class="earth-land" d="M461.4 315.6c1.8-1.5 4-.5 4.6 1.3.4 1.6-1 2.8-2.4 3.2-1.8.4-3.5-.6-3.6-2 0-.9.6-1.8 1.4-2.5Z" />
              <g class="earth-moon">
                <circle cx="479" cy="320" r="1.9" fill="#cfd8e4" />
              </g>
            </g>
          </g>
          <g class="solar-path p4">
            <circle cx="502" cy="320" r="6.2" fill="url(#pl-mars)" />
          </g>
          <g class="solar-path p5">
            <g class="jupiter">
              <circle cx="542" cy="320" r="11.5" fill="url(#pl-jupiter)" />
              <path class="jupiter-band" d="M531.6 316.6h20.8M531.8 323.2h20.6" />
              <circle class="jupiter-spot" cx="545" cy="319" r="2.5" />
            </g>
          </g>
          <g class="solar-path p6">
            <g class="saturn">
              <ellipse class="saturn-ring" cx="582" cy="320" rx="18.5" ry="5" transform="rotate(-19 582 320)" />
              <circle cx="582" cy="320" r="9.4" fill="url(#pl-saturn)" />
              <ellipse class="saturn-ring front" cx="582" cy="320" rx="18.5" ry="5" transform="rotate(-19 582 320)" />
            </g>
          </g>
        </g>
      </svg>
    </div>
  </div>
</template>
