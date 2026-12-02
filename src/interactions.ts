/* 桌面端手感：卡片跟随鼠标倾斜、暗色卡片聚光灯、角色页共享元素转场 */
const FLIGHT_KEY = 'pine-shared-flight'
const SURFACE = '.panel, .card, .entry-card, .ranking-item, .ch-card, .roster-card, .forum-post'

type Flight = { id: string; x: number; y: number; w: number; h: number; at: number }

let tiltEl: HTMLElement | null = null
let spotEl: HTMLElement | null = null
let frame = 0
let last = { x: 0, y: 0 }

const root = () => document.documentElement
const lively = () => root().dataset.motion !== 'off' &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches

function resetTilt(el: HTMLElement | null) {
  if (!el) return
  el.style.removeProperty('transform')
  el.style.removeProperty('--sx')
  el.style.removeProperty('--sy')
  el.classList.remove('tilting')
}

function paint(x: number, y: number, target: Element | null) {
  const tilt = target?.closest<HTMLElement>('.tilt') ?? null
  if (tiltEl && tiltEl !== tilt) resetTilt(tiltEl)
  tiltEl = tilt
  if (tilt && lively()) {
    const rect = tilt.getBoundingClientRect()
    const px = (x - rect.left) / Math.max(1, rect.width)
    const py = (y - rect.top) / Math.max(1, rect.height)
    const max = Number(tilt.dataset.tilt || 5)
    tilt.classList.add('tilting')
    tilt.style.transform = 'perspective(900px) rotateX(' + ((.5 - py) * max * 2).toFixed(2) +
      'deg) rotateY(' + ((px - .5) * max * 2).toFixed(2) + 'deg) translateY(-4px) scale(1.02)'
    tilt.style.setProperty('--sx', (px * 100).toFixed(1) + '%')
    tilt.style.setProperty('--sy', (py * 100).toFixed(1) + '%')
  }

  const spot = target?.closest<HTMLElement>(SURFACE) ?? null
  if (spotEl && spotEl !== spot) {
    spotEl.style.removeProperty('--sx')
    spotEl.style.removeProperty('--sy')
  }
  spotEl = spot
  if (spot) {
    const rect = spot.getBoundingClientRect()
    spot.style.setProperty('--sx', ((x - rect.left) / Math.max(1, rect.width) * 100).toFixed(1) + '%')
    spot.style.setProperty('--sy', ((y - rect.top) / Math.max(1, rect.height) * 100).toFixed(1) + '%')
  }
}

/* 共享元素转场：列表里点进角色页时记住头像的位置，下一页再把头像从原位飞过去 */
export function playArrival(el: Element | null | undefined, id: string) {
  if (!el || !lively()) return
  let flight: Flight
  try {
    const raw = sessionStorage.getItem(FLIGHT_KEY)
    if (!raw) return
    sessionStorage.removeItem(FLIGHT_KEY)
    flight = JSON.parse(raw) as Flight
  } catch { return }
  if (!flight || flight.id !== id || Date.now() - flight.at > 15000) return
  const to = el.getBoundingClientRect()
  if (!to.width || !to.height) return
  const scale = Math.max(.2, Math.min(2.4, flight.w / to.width))
  const from = 'translate(' + (flight.x - to.left) + 'px,' + (flight.y - to.top) + 'px) scale(' + scale.toFixed(3) + ')'
  el.animate([
    { transform: from, borderRadius: '50%', opacity: .85, offset: 0 },
    { transform: 'translate(0,0) scale(1.04)', borderRadius: '18px', opacity: 1, offset: .82 },
    { transform: 'none', borderRadius: '0.85rem', opacity: 1, offset: 1 },
  ], { duration: 620, easing: 'cubic-bezier(.22,.86,.24,1)' })
  document.querySelector('.ch-page')?.classList.add('ch-arrived')
}

export function installInteractions() {
  window.addEventListener('pointermove', event => {
    if (event.pointerType && event.pointerType !== 'mouse') return
    root().style.setProperty('--cursor-x', event.clientX + 'px')
    root().style.setProperty('--cursor-y', event.clientY + 'px')
    root().dataset.pointer = 'on'
    last = { x: event.clientX, y: event.clientY }
    const target = event.target as Element | null
    if (frame) return
    frame = requestAnimationFrame(() => { frame = 0; paint(last.x, last.y, target) })
  }, { passive: true })

  window.addEventListener('pointerleave', () => {
    root().dataset.pointer = 'off'
    resetTilt(tiltEl)
    tiltEl = null
    if (spotEl) { spotEl.style.removeProperty('--sx'); spotEl.style.removeProperty('--sy') }
    spotEl = null
  })

  window.addEventListener('scroll', () => { resetTilt(tiltEl); tiltEl = null }, { passive: true })

  /* 点进角色详情前记录头像方框 */
  document.addEventListener('click', event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const anchor = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
    if (!anchor) return
    const match = (anchor.getAttribute('href') || '').match(/^\/characters\/([a-f0-9-]{36})(?:$|[?#])/i)
    if (!match) return
    const scope = anchor.closest('li, .ranking-item, .card, .entry-card') ?? anchor
    const avatar = (scope.querySelector('.avatar') ?? anchor.querySelector('.avatar')) as HTMLElement | null
    if (!avatar) return
    const rect = avatar.getBoundingClientRect()
    if (!rect.width) return
    try {
      sessionStorage.setItem(FLIGHT_KEY, JSON.stringify({
        id: match[1], x: rect.left, y: rect.top, w: rect.width, h: rect.height, at: Date.now(),
      } satisfies Flight))
    } catch { /* 隐私模式下忽略 */ }
  })
}
