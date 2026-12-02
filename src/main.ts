import { createApp } from 'vue'
import App from './App.vue'
import './style.css'
import './appearance'
import { installInteractions } from './interactions'
createApp(App).mount('#app')

installInteractions()

/* 点击涟漪反馈 */
document.addEventListener('click', event => {
  const target = event.target as Element | null
  const hit = target?.closest?.('button:not([disabled]), .card, .entry-card, .nav-me, .tabs button') as HTMLElement | null
  if (!hit) return
  const rect = hit.getBoundingClientRect()
  const size = Math.max(rect.width, rect.height) * 2.2
  const ripple = document.createElement('span')
  ripple.className = 'ripple'
  ripple.style.width = ripple.style.height = size + 'px'
  ripple.style.left = (event as MouseEvent).clientX - rect.left + 'px'
  ripple.style.top = (event as MouseEvent).clientY - rect.top + 'px'
  hit.appendChild(ripple)
  window.setTimeout(() => ripple.remove(), 600)
})
