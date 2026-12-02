<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import Avatar from './Avatar.vue'
import NavWidgets from './NavWidgets.vue'
import WeatherEffect from './WeatherEffect.vue'
import QinglanMap from './QinglanMap.vue'
import { campusEvents, campusQuotes, pickDifferent } from './campus-daily'
import OcCarousel from './OcCarousel.vue'
import HomeGlobe from './HomeGlobe.vue'
import MediaPanel from './MediaPanel.vue'
import VisitorPanel from './VisitorPanel.vue'
import SitePanel from './SitePanel.vue'
import WorldPanel from './WorldPanel.vue'
import RelationGraph from './RelationGraph.vue'
import ForumPanel from './ForumPanel.vue'
import AdminForumPanel from './AdminForumPanel.vue'
import ViewingHistory from './ViewingHistory.vue'
import DiscoveryFeed from './DiscoveryFeed.vue'
import CommunityPanel from './CommunityPanel.vue'
import VisitorHome from './VisitorHome.vue'
import MessagePanel from './MessagePanel.vue'
import SignIn from './SignIn.vue'
import CharacterDetail from './CharacterDetail.vue'
import CalendarPanel from './CalendarPanel.vue'
import RosterPanel from './RosterPanel.vue'
import HomeCalendar from './HomeCalendar.vue'
import NotificationBell from './NotificationBell.vue'
import AboutPage from './AboutPage.vue'
import OcPanel from './OcPanel.vue'
import GrowthPanel from './GrowthPanel.vue'
import QuizPanel from './QuizPanel.vue'
import RankingPanel from './RankingPanel.vue'
import PrivacyPanel from './PrivacyPanel.vue'
import AppearancePanel from './AppearancePanel.vue'
import Icon from './Icon.vue'
import ToastHost from './ToastHost.vue'
import { rosterPage } from './roster'
import { refreshSession, sessionName, sessionReady } from './session'
import { loadRemarks } from './names'
import { clearEconomy, examPassed, loadEconomy } from './economy'
import { clearSignin, loadSignin } from './signin'

type Character = { featuredOc?: boolean; id: string; name: string; summary: string; biography?: string; category?: string; tags?: string; archived?: boolean; pinned?: boolean; publishedAt?: string | null
  alias?: string; gender?: string; age?: string; species?: string; occupation?: string; personality?: string; appearance?: string; likes?: string
  birthday?: string; height?: string; weight?: string; mine?: boolean }
const path = location.pathname.replace(/\/$/, '')
const admin = path === '/admin'
const mine = path === '/me'
const viewedVisitor = mine ? new URLSearchParams(location.search).get('visitor') : null
const forum = path === '/forum'
const messagesPage = path === '/messages'
const calendarPage = path === '/calendar'
const aboutPage = path === '/about'
const privacyPage = path === '/privacy'
const appearancePage = path === '/appearance'
const ocPage = path === '/oc'
const quizPage = path === '/quiz'
const detailId = path.startsWith('/characters/') ? path.split('/')[2] : ''
const index = path === '/characters'
type Relation = InstanceType<typeof RelationGraph>['$props']['edges']
const edges = ref<Relation>([])
const records = ref<Character[]>([])
const ready = ref(false)
const signedIn = ref(false)
const password = ref('')
const accessCode = ref('')
const busy = ref(false)
const error = ref('')
const notice = ref('')
const avatarRevision = ref(0)
const cropImage = ref<ImageBitmap>()
const cropCanvas = ref<HTMLCanvasElement>()
const zoom = ref(1)
const cropX = ref(50)
const cropY = ref(50)
let cropDrag: { pointer: number; x: number; y: number; startX: number; startY: number } | undefined
function startCropDrag(event: PointerEvent) {
  if (event.button !== 0 || !cropCanvas.value) return
  cropCanvas.value.setPointerCapture(event.pointerId)
  cropDrag = { pointer: event.pointerId, x: event.clientX, y: event.clientY, startX: cropX.value, startY: cropY.value }
}
function moveCropDrag(event: PointerEvent) {
  const image = cropImage.value
  const canvas = cropCanvas.value
  if (!image || !canvas || cropDrag?.pointer !== event.pointerId) return
  const size = Math.min(image.width, image.height) / zoom.value
  const scale = size / canvas.getBoundingClientRect().width
  const range = (start: number, movement: number, imageLength: number) =>
    imageLength > size ? Math.max(0, Math.min(100, start - movement * scale * 100 / (imageLength - size))) : start
  cropX.value = range(cropDrag.startX, event.clientX - cropDrag.x, image.width)
  cropY.value = range(cropDrag.startY, event.clientY - cropDrag.y, image.height)
}
function stopCropDrag() {
  cropDrag = undefined
}
function zoomCrop(event: WheelEvent) {
  if (event.deltaY === 0) return
  zoom.value = Math.max(1, Math.min(4, Math.round((zoom.value - Math.sign(event.deltaY) * .1) * 10) / 10))
  stopCropDrag()
}
function cancelCrop() {
  stopCropDrag()
  cropImage.value?.close()
  cropImage.value = undefined
}

watch([cropCanvas, cropImage, zoom, cropX, cropY], () => {
  const canvas = cropCanvas.value
  const image = cropImage.value
  if (!canvas || !image) return
  const size = Math.min(image.width, image.height) / zoom.value
  const context = canvas.getContext('2d')!
  context.clearRect(0, 0, 256, 256)
  context.drawImage(image, (image.width - size) * cropX.value / 100,
    (image.height - size) * cropY.value / 100, size, size, 0, 0, 256, 256)
}, { flush: 'post' })
const query = ref('')
const drawn = ref<Character>()
const drawnEvent = ref('')
const drawnQuote = ref<(typeof campusQuotes)[number]>()
function drawCharacter() {
  const candidates = records.value.filter(item => item.id !== drawn.value?.id)
  const pool = candidates.length ? candidates : records.value
  drawn.value = pool[Math.floor(Math.random() * pool.length)]
  drawnEvent.value = pickDifferent<string>(campusEvents, drawnEvent.value)
  drawnQuote.value = pickDifferent(campusQuotes, drawnQuote.value)
}
const sectionTabs = [
  { key: 'discover', label: '发现', icon: 'search' },
  { key: 'roster', label: '角色名录', icon: 'users' },
  { key: 'ranking', label: '排行榜', icon: 'star' },
  { key: 'relations', label: '关系网', icon: 'relation' },
  { key: 'draw', label: '每日抽签', icon: 'sparkles' },
  { key: 'gallery', label: '图库', icon: 'image' },
  { key: 'world', label: '松界档案', icon: 'book' },
  { key: 'map', label: '校园地图', icon: 'map' },
]
const initialTab = sectionTabs.some(item => item.key === location.hash.slice(1)) ? location.hash.slice(1) : 'roster'
const tab = ref(initialTab)
watch(tab, value => { history.replaceState(null, '', '#' + value) })
window.addEventListener('hashchange', () => {
  const key = location.hash.slice(1)
  if (sectionTabs.some(item => item.key === key)) tab.value = key
})
/* 私信页的两个标签：私信 / 通知 */
/* 页面类型标记：首页走科技风，名录页走浅灰卡片风，其余内页保持原样 */
const pageKind = admin ? 'admin' : mine ? 'me' : privacyPage ? 'privacy' : appearancePage ? 'appearance' : forum ? 'forum' : messagesPage ? 'messages'
  : calendarPage ? 'calendar' : aboutPage ? 'about' : ocPage ? 'oc' : quizPage ? 'quiz' : detailId ? 'detail' : index ? 'roster' : 'home'
document.documentElement.dataset.page = pageKind
/* 未登录时论坛与 OC 入口显示为锁定状态 */
const locked = computed(() => sessionReady.value && !sessionName.value)
const homeEntries = computed(() => {
  const entries = [
    { href: '/characters', title: '角色名录', desc: '认识松界的每一位居民', icon: 'users' },
    { href: '/oc', title: '我的 OC', desc: '上传自己的角色与角色故事', icon: 'user' },
    { href: '/calendar', title: '松界日历', desc: '节日、农历、签到与角色生日', icon: 'calendar' },
    { href: '/characters#relations', title: '关系网', desc: '看角色之间的连线与故事', icon: 'relation' },
    { href: '/characters#ranking', title: '角色排行榜', desc: '热度榜与评分榜，看谁最受欢迎', icon: 'star' },
    { href: '/quiz', title: '入站答题', desc: '答对 7 题解锁留言，领松果奖励', icon: 'sparkles' },
    { href: '/characters#draw', title: '每日抽签', desc: '抽一位角色，抽一段小事件', icon: 'sparkles' },
    { href: '/characters#gallery', title: '图库', desc: '作品与角色的照片墙', icon: 'image' },
    { href: '/characters#world', title: '松界档案', desc: '故事、时间线与世界观百科', icon: 'book' },
    { href: '/characters#map', title: '校园地图', desc: '点开地图上的每一处标记', icon: 'map' },
    { href: '/forum', title: '校友论坛', desc: '发帖聊天，和大家分享故事', icon: 'chat' },
    { href: '/messages', title: '私信与消息', desc: '私聊、点赞与回复提醒', icon: 'bell' },
    { href: '/about', title: '关于我们', desc: '虚构声明、世界观与创作守则', icon: 'quote' },
  ]
  /* 通过答题后移除入口卡，后面的卡片自动向前靠 */
  const visible = examPassed.value ? entries.filter(entry => entry.href !== '/quiz') : entries
  if (!locked.value) return visible
  return visible.map(entry => entry.href === '/forum'
    ? { ...entry, href: '/me', desc: '登录访客账号后解锁', icon: 'lock' }
    : entry.href === '/oc'
      ? { ...entry, href: '/me', desc: '登录后上传自己的角色', icon: 'lock' }
      : entry)
})
const dragging = ref('')
const shown = computed(() => records.value.filter(item => ([item.name, item.summary, item.category, item.tags].join(' ')).toLowerCase().includes(query.value.trim().toLowerCase())))
/* 首页统计：归属数量（角色名录的分组数由 RosterPanel 自己算） */
const homeFeatured = computed(() => [...shown.value].sort((a, b) =>
  Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || Number(Boolean(b.featuredOc)) - Number(Boolean(a.featuredOc))
).slice(0, 6))
const groupCount = computed(() => new Set(records.value.map(item => item.category?.trim() || '未分类')).size)
const blank = () => ({ id: '', name: '', summary: '', biography: '', category: '', tags: '', archived: false, published: false,
  alias: '', gender: '', age: '', species: '', occupation: '', personality: '', appearance: '', likes: '', birthday: '', height: '', weight: '' })
const draft = ref(blank())
const characterHistory = ref<{ id: string; content: Omit<ReturnType<typeof blank>, 'id'>; createdAt: string }[]>([])
watch(() => draft.value.id, () => { cancelCrop(); characterHistory.value = [] })
const siteTitle = ref('松界 PineVerse')
const theme = ref(localStorage.getItem('pine-theme') || 'system')
fetch('/api/site').then(response => response.ok ? response.json() : null).then(site => {
  if (!site) return
  siteTitle.value = site.title
  document.title = site.title
  if (!localStorage.getItem('pine-theme')) theme.value = site.theme
}).catch(() => {})
function storeTheme() { localStorage.setItem('pine-theme', theme.value) }
/* 顶栏的明暗切换：跟随系统 / 浅色 / 深色 */
const themeIcon = computed(() => theme.value === 'dark' ? 'moon' : theme.value === 'light' ? 'sun' : 'settings')
function pickTheme(value: string) {
  theme.value = value
  storeTheme()
  document.documentElement.dataset.theme = value
}
function toggleTheme() {
  const dark = document.documentElement.dataset.theme === 'dark' ||
    (theme.value === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  pickTheme(dark ? 'light' : 'dark')
}
function syncTheme(event: Event) {
  const value = (event as CustomEvent<string>).detail
  if (value) theme.value = value
}
const motion = ref(localStorage.getItem('pine-motion') !== 'off')
/* 左侧快捷导航：可以收起成只剩图标，状态记在本机 */
const railCollapsed = ref(localStorage.getItem('pine-rail') === '1')
watch(railCollapsed, value => localStorage.setItem('pine-rail', value ? '1' : '0'))
const navAvatar = ref(true)
const avatarVersion = ref(0)
window.addEventListener('pine-avatar', () => { navAvatar.value = true; avatarVersion.value++ })
onMounted(() => {
  void refreshSession()
  fetch('/api/visitor/profile/avatar').then(response => { navAvatar.value = response.ok; if (response.ok) avatarVersion.value = Date.now() }).catch(() => { navAvatar.value = false })
  window.addEventListener('pine-theme', syncTheme)

})
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)')
function syncDark() {
  const dark = theme.value === 'dark' || (theme.value === 'system' && darkQuery.matches)
  document.documentElement.dataset.dark = dark ? 'on' : 'off'
}
watch(theme, value => {
  document.documentElement.dataset.theme = value
  syncDark()
}, { immediate: true })
darkQuery.addEventListener('change', syncDark)
watch(motion, value => {
  document.documentElement.dataset.motion = value ? 'on' : 'off'
  localStorage.setItem('pine-motion', value ? 'on' : 'off')
}, { immediate: true })

class ApiError extends Error {
  constructor(public status: number, message: string) { super(message) }
}
async function api<T>(path: string, method = 'GET', body?: object): Promise<T> {
  const response = await fetch('/api' + path, { method, ...(body ? {
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  } : {}) })
  if (!response.ok) {
    const data = await response.json()
    throw new ApiError(response.status, data.message)
  }
  return response.status === 204 ? undefined as T : await response.json()
}
async function loadAdmin() {
  const [characters, graph] = await Promise.all([api<Character[]>('/admin/characters'), api<Relation>('/admin/relations')])
  records.value = characters
  edges.value = graph
  signedIn.value = true
}
async function act(action: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  notice.value = ''
  try { await action() } catch (reason) {
    if (admin && signedIn.value && reason instanceof ApiError && reason.status === 401) {
      signedIn.value = false
      records.value = []
      draft.value = blank()
    }
    error.value = reason instanceof ApiError ? reason.message : '连接失败，请重试'
  } finally { busy.value = false }
}
onMounted(async () => {
  await act(async () => {
    if (admin) {
      try { await loadAdmin() } catch (reason) {
        if (!(reason instanceof ApiError && reason.status === 401)) throw reason
      }
    } else if (!detailId && !mine) {
      records.value = await api<Character[]>('/characters')
      if (index) edges.value = await api<Relation>('/relations')
    }
  })
  ready.value = true
})
/* 登录状态变化时同步成长数据与签到记录 */
watch(sessionName, name => {
  if (name) { void loadEconomy(); void loadSignin(); void loadRemarks() }
  else { clearEconomy(); clearSignin(); void loadRemarks() }
}, { immediate: true })
const login = () => act(async () => {
  try { await api('/admin/login', 'POST', { password: password.value, accessCode: accessCode.value.trim() }) }
  finally { password.value = ''; accessCode.value = '' }
  await loadAdmin()
})
const logout = () => act(async () => {
  await api('/admin/logout', 'POST')
  signedIn.value = false
  records.value = []
  draft.value = blank()
})
function edit(item: Character) {
  draft.value = { id: item.id, name: item.name, summary: item.summary, biography: item.biography ?? '', category: item.category ?? '', tags: item.tags ?? '', archived: !!item.archived, published: !!item.publishedAt,
    alias: item.alias ?? '', gender: item.gender ?? '', age: item.age ?? '', species: item.species ?? '', occupation: item.occupation ?? '', personality: item.personality ?? '', appearance: item.appearance ?? '', likes: item.likes ?? '',
    birthday: item.birthday ?? '', height: item.height ?? '', weight: item.weight ?? '' }
  notice.value = ''
}
function loadCharacterHistory() {
  return act(async () => {
    characterHistory.value = await api<typeof characterHistory.value>('/admin/characters/' + draft.value.id + '/history')
    if (!characterHistory.value.length) notice.value = '还没有历史版本'
  })
}
function deleteCharacter(target?: Character) {
  const id = target?.id ?? draft.value.id
  const name = target?.name ?? draft.value.name
  if (!id || !window.confirm('删除角色「' + name + '」？档案、头像、图片、评论和关系连线会一并删掉，无法撤销。')) return
  return act(async () => {
    await api('/admin/characters/' + id, 'DELETE')
    if (draft.value.id === id) draft.value = blank()
    await loadAdmin()
    notice.value = '角色「' + name + '」已删除'
  })
}
async function uploadAvatar(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  const id = draft.value.id
  if (!file || !id) return
  await act(async () => {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
      notice.value = '请选择 10 MB 以内的 JPG、PNG 或 WebP 图片'
      return
    }
    let image: ImageBitmap
    try { image = await createImageBitmap(file) }
    catch { notice.value = '无法打开这张图片，请换一张'; return }
    cancelCrop()
    zoom.value = 1
    cropX.value = cropY.value = 50
    cropImage.value = image
  })
}

function saveCrop() {
  const id = draft.value.id
  const canvas = cropCanvas.value
  if (!id || !canvas) return
  return act(async () => {
    const body = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
    if (!body) throw new Error('无法转换图片')
    const response = await fetch('/api/admin/characters/' + id + '/avatar', {
      method: 'PUT', headers: { 'Content-Type': 'image/png' }, body,
    })
    if (!response.ok) throw new ApiError(response.status, (await response.json()).message)
    cancelCrop()
    avatarRevision.value++
    notice.value = '头像已保存'
  })
}
function moveCharacter(id: string, target: number) {
  return act(async () => {
    const ordered = [...records.value]
    const from = ordered.findIndex(item => item.id === id)
    if (from < 0 || from === target || target < 0 || target >= ordered.length) return
    const [moved] = ordered.splice(from, 1)
    ordered.splice(target, 0, moved)
    await api('/admin/character-order', 'PUT', { ids: ordered.map(item => item.id) })
    records.value = ordered
    notice.value = '角色顺序已保存'
  })
}
function pinCharacter(item: Character) {
  return act(async () => {
    await api('/admin/characters/' + item.id + '/pin', 'PUT', { pinned: !item.pinned })
    item.pinned = !item.pinned
    notice.value = item.pinned ? '角色已置顶' : '已取消置顶'
  })
}
function dropCharacter(target: number) {
  const id = dragging.value
  dragging.value = ''
  if (id) void moveCharacter(id, target)
}
const save = () => act(async () => {
  const { id, ...body } = draft.value
  const updated = await api<Character>('/admin/characters' + (id ? '/' + id : ''), id ? 'PUT' : 'POST', body)
  edit(updated)
  records.value = await api<Character[]>('/admin/characters')
  edges.value = await api<Relation>('/admin/relations')
  notice.value = updated.publishedAt ? '已保存并公开' : '已保存为草稿'
})
</script>

<template>
  <a class="skip" href="#main">跳到内容</a>
  <div class="cursor-glow" aria-hidden="true"></div>
  <WeatherEffect />
  <header class="bar">
    <a class="brand" href="/" title="回到松界首页"><img src="/logo.svg" alt="" width="36" height="36"><span>{{ siteTitle }}</span></a>
    <nav aria-label="主导航">
      <a href="/" title="首页：本站介绍与 OC 闪卡" :aria-current="!admin && !mine && !forum && !messagesPage && !calendarPage && !aboutPage && !ocPage && !quizPage && !index && !detailId ? 'page' : undefined"><Icon name="home" />首页</a>
      <div class="nav-drop">
        <a href="/characters" class="nav-drop-link" aria-haspopup="true" title="角色：名录、排行榜、关系网、图库与松界档案" :aria-current="index || !!detailId ? 'page' : undefined"><Icon name="users" />角色<Icon name="down" class="nav-caret" /></a>
        <div class="nav-menu" role="menu" aria-label="角色分区">
          <a href="/characters#discover" role="menuitem"><Icon name="search" /><span><strong>发现</strong><small>搜索角色、帖子与用户</small></span></a>
          <a href="/characters" role="menuitem"><Icon name="users" /><span><strong>角色名录</strong><small>按归属分组浏览全部居民</small></span></a>
          <a href="/characters#ranking" role="menuitem"><Icon name="star" /><span><strong>角色排行榜</strong><small>热度榜与评分榜</small></span></a>
          <a href="/characters#relations" role="menuitem"><Icon name="relation" /><span><strong>关系网</strong><small>角色之间的连线与故事</small></span></a>
          <a href="/characters#gallery" role="menuitem"><Icon name="image" /><span><strong>图库</strong><small>作品与角色的照片墙</small></span></a>
          <a href="/characters#world" role="menuitem"><Icon name="book" /><span><strong>松界档案</strong><small>故事、时间线与世界观</small></span></a>
          <a href="/characters#map" role="menuitem"><Icon name="map" /><span><strong>校园地图</strong><small>点开地图上的每一处标记</small></span></a>
        </div>
      </div>
      <a v-if="!locked" href="/oc" title="我的 OC：上传自己的角色与角色故事" :aria-current="ocPage ? 'page' : undefined"><Icon name="user" />OC</a>
      <span v-else class="nav-locked" title="登录访客账号后可上传自己的角色"><Icon name="lock" />OC</span>
      <a v-if="!examPassed" href="/quiz" title="入站答题：答对 7 题解锁留言并领松果" :aria-current="quizPage ? 'page' : undefined"><Icon name="sparkles" />答题</a>
      <a href="/calendar" title="松界日历：节日、农历与角色生日" :aria-current="calendarPage ? 'page' : undefined"><Icon name="calendar" />日历</a>
      <a v-if="!locked" href="/forum" title="校友论坛：发帖、回帖、聊天" :aria-current="forum ? 'page' : undefined"><Icon name="chat" />论坛</a>
      <span v-else class="nav-locked" title="登录访客账号后可查看论坛"><Icon name="lock" />论坛</span>
      <a href="/about" title="关于我们：虚构声明与创作守则" :aria-current="aboutPage ? 'page' : undefined"><Icon name="logo" />关于</a>
      <a v-if="admin && signedIn" href="/admin" title="角色管理、内容与站点设置（需密码）" :aria-current="admin ? 'page' : undefined"><Icon name="shield" />管理</a>
    </nav>
    <NavWidgets />
    <div class="preferences">
      <NotificationBell />
      <div class="nav-drop nav-me-drop">
        <a class="nav-me" href="/me" aria-haspopup="true" title="我的主页：头像、背景、收藏与足迹" :aria-current="mine ? 'page' : undefined">
          <img v-if="navAvatar" class="nav-avatar" :src="'/api/visitor/profile/avatar?v=' + avatarVersion" alt="" @error="navAvatar = false">
          <Icon v-else name="user" />
          <span>我的</span><Icon name="down" class="nav-caret" />
        </a>
        <div class="nav-menu nav-menu-right" role="menu" aria-label="我的">
          <a href="/me" role="menuitem"><Icon name="user" /><span><strong>我的主页</strong><small>头像、背景、我的 OC</small></span></a>
          <a href="/privacy" role="menuitem"><Icon name="shield" /><span><strong>隐私设置</strong><small>资料可见、关系与足迹</small></span></a>
          <a href="/appearance" role="menuitem"><Icon name="sparkles" /><span><strong>外观设置</strong><small>主题色、背景与质感</small></span></a>
          <a href="/messages" role="menuitem"><Icon name="chat" /><span><strong>私信与通知</strong><small>聊天记录与提醒</small></span></a>
        </div>
      </div>
      <div class="nav-drop theme-drop">
        <button type="button" class="nav-theme-btn" :title="'当前：' + (theme === 'dark' ? '深色' : theme === 'light' ? '浅色' : '跟随系统') + '，点击切换'" @click="toggleTheme">
          <Icon :name="themeIcon" />外观<Icon name="down" class="nav-caret" />
        </button>
        <div class="nav-menu nav-menu-right nav-menu-compact" role="menu" aria-label="明暗模式">
          <button type="button" role="menuitemradio" :aria-checked="theme === 'system'" @click="pickTheme('system')"><Icon name="settings" /><span><strong>跟随系统</strong><small>由系统自动切换</small></span></button>
          <button type="button" role="menuitemradio" :aria-checked="theme === 'light'" @click="pickTheme('light')"><Icon name="sun" /><span><strong>浅色模式</strong><small>白天看着更清爽</small></span></button>
          <button type="button" role="menuitemradio" :aria-checked="theme === 'dark'" @click="pickTheme('dark')"><Icon name="moon" /><span><strong>深色模式</strong><small>夜里看档案不刺眼</small></span></button>
          <a href="/appearance" role="menuitem"><Icon name="sparkles" /><span><strong>更多外观</strong><small>主题色、背景与玻璃质感</small></span></a>
          <button type="button" role="menuitemcheckbox" :aria-checked="motion" @click="motion = !motion"><Icon name="motion" /><span><strong>动效{{ motion ? '开' : '关' }}</strong><small>{{ motion ? '点击关闭全站动画' : '点击开启动画效果' }}</small></span></button>
        </div>
      </div>
    </div>
    <span v-if="pageKind === 'roster' && tab === 'roster'" class="bar-counter"
          :title="'第 ' + rosterPage.index + ' / ' + rosterPage.total + ' 组'">{{ rosterPage.index }} / {{ rosterPage.total }}</span>
  </header>

  <div class="app-body" :class="{ 'has-rail': pageKind !== 'home' && pageKind !== 'admin', 'rail-collapsed': railCollapsed }">
    <nav v-if="pageKind !== 'home' && pageKind !== 'admin'" class="app-rail" :class="{ 'is-collapsed': railCollapsed }" aria-label="快捷导航">
      <button type="button" class="rail-toggle" :aria-expanded="!railCollapsed" :aria-label="railCollapsed ? '展开左侧导航' : '收起左侧导航'" :title="railCollapsed ? '展开左侧导航' : '收起左侧导航'"
              @click="railCollapsed = !railCollapsed">
        <Icon :name="railCollapsed ? 'arrow' : 'back'" /><span>{{ railCollapsed ? '展开' : '收起' }}</span>
      </button>
      <a href="/" title="首页"><Icon name="home" /><span>首页</span></a>
      <a href="/characters#discover" title="发现" :aria-current="pageKind === 'roster' && tab === 'discover' ? 'page' : undefined"><Icon name="search" /><span>发现</span></a>
      <a href="/characters" title="角色名录" :aria-current="pageKind === 'roster' && tab === 'roster' || !!detailId ? 'page' : undefined"><Icon name="users" /><span>角色</span></a>
      <a href="/characters#ranking" title="角色排行榜" :aria-current="pageKind === 'roster' && tab === 'ranking' ? 'page' : undefined"><Icon name="star" /><span>排行</span></a>
      <a :href="locked ? '/me' : '/forum'" title="校友论坛" :aria-current="forum ? 'page' : undefined"><Icon :name="locked ? 'lock' : 'chat'" /><span>论坛</span></a>
      <a href="/messages" title="私信与通知" :aria-current="messagesPage ? 'page' : undefined"><Icon name="bell" /><span>私信</span></a>
      <a href="/me" title="我的主页" :aria-current="mine ? 'page' : undefined"><Icon name="user" /><span>我的</span></a>
      <a href="/privacy" title="隐私设置" :aria-current="privacyPage ? 'page' : undefined"><Icon name="shield" /><span>隐私</span></a>
      <a href="/appearance" title="外观设置" :aria-current="appearancePage ? 'page' : undefined"><Icon name="sparkles" /><span>外观</span></a>
    </nav>

  <main id="main" class="wrap" :class="'kind-' + pageKind">
    <p v-if="error" class="feedback" role="alert">{{ error }}</p>
    <p v-if="!ready" role="status">正在载入…</p>
    <template v-else-if="admin">
      <header class="page-head"><h1><Icon name="shield" /> 角色管理</h1><p>角色、关系与站点内容的后台。</p></header>
      <form v-if="!signedIn" class="panel login" @submit.prevent="login">
        <label><Icon name="shield" /> 管理员密码<input v-model="password" type="password" autocomplete="current-password" maxlength="256" required></label>
        <label><Icon name="star" /> 管理员访问码<input v-model.trim="accessCode" type="password" autocomplete="off" maxlength="64" required></label>
        <button class="primary" :disabled="busy"><Icon name="arrow" /> 登录</button>
      </form>
      <div v-else class="admin-grid">
        <aside class="panel">
          <div class="toolbar"><button type="button" title="创建一个新角色草稿" :disabled="busy" @click="draft = blank(); notice = ''"><Icon name="plus" />新建角色</button><button type="button" title="退出管理员登录" :disabled="busy" @click="logout"><Icon name="logout" />退出登录</button></div>
          <p v-if="!records.length">暂无角色。</p>
          <p v-if="records.length > 1" class="feedback">拖动角色或使用箭头调整顺序。</p>
          <ul class="edit-list">
            <li v-for="(item, position) in records" :key="item.id" class="sortable-row"
                :class="{ dragging: dragging === item.id }" :draggable="!busy"
                @dragstart="dragging = item.id; $event.dataTransfer?.setData('text/plain', item.id)"
                @dragend="dragging = ''" @dragover.prevent @drop.prevent="dropCharacter(position)">
              <button :disabled="busy" type="button" :aria-pressed="draft.id === item.id" @click="edit(item)">
                <Avatar :name="item.name" :id="item.id" :revision="avatarRevision" admin />{{ item.name }}
                <small>{{ item.archived ? '归档' : item.publishedAt ? '公开' : '草稿' }}</small>
              </button>
              <button type="button" :disabled="busy" :aria-pressed="!!item.pinned" :aria-label="(item.pinned ? '取消置顶' : '置顶') + item.name" @click="pinCharacter(item)"><Icon name="pin" /></button>
              <button type="button" :aria-label="'上移' + item.name" :disabled="busy || position === 0" @click="moveCharacter(item.id, position - 1)"><Icon name="up" /></button>
              <button type="button" :aria-label="'下移' + item.name" :disabled="busy || position === records.length - 1" @click="moveCharacter(item.id, position + 1)"><Icon name="down" /></button>
              <button class="row-delete" type="button" :title="'删除角色 ' + item.name" :aria-label="'删除' + item.name" :disabled="busy" @click="deleteCharacter(item)"><Icon name="trash" /></button>
            </li>
          </ul>
        </aside>
        <form class="panel editor" @submit.prevent="save">
          <fieldset :disabled="busy">
            <legend><Icon :name="draft.id ? 'edit' : 'plus'" /> {{ draft.id ? '编辑角色' : '新建角色' }}</legend>
            <div v-if="draft.id" class="avatar-editor">
              <Avatar :name="draft.name" :id="draft.id" :revision="avatarRevision" admin />
              <label><Icon name="upload" /> 上传头像（JPG、PNG、WebP）<input type="file" accept="image/jpeg,image/png,image/webp" @change="uploadAvatar"></label>
            </div>
            <p v-else>保存角色后可上传头像。</p>
            <div v-if="cropImage" class="crop-editor">
              <canvas ref="cropCanvas" width="256" height="256" aria-label="头像裁剪预览"
                      @pointerdown="startCropDrag" @pointermove="moveCropDrag"
                      @pointerup="stopCropDrag" @pointercancel="stopCropDrag" @lostpointercapture="stopCropDrag"
                      @wheel.prevent="zoomCrop"></canvas>
              <div>
                <p class="feedback">拖动预览调整位置，滚轮缩放。</p><label>缩放（{{ zoom.toFixed(1) }} 倍）<input v-model.number="zoom" type="range" min="1" max="4" step=".1"></label>
                <label>水平位置<input v-model.number="cropX" type="range" min="0" max="100"></label>
                <label>垂直位置<input v-model.number="cropY" type="range" min="0" max="100"></label>
                <div class="toolbar">
                  <button type="button" class="primary" @click="saveCrop"><Icon name="upload" /> 保存头像</button>
                  <button type="button" @click="cancelCrop"><Icon name="back" /> 取消</button>
                </div>
              </div>
            </div>
            <label>名称<input v-model.trim="draft.name" maxlength="120" required></label>
            <label>简介<textarea v-model="draft.summary" rows="3" maxlength="500"></textarea></label>
            <div class="field-grid">
              <label>别名<input v-model.trim="draft.alias" maxlength="120" placeholder="小名、外号"></label>
              <label>性别<input v-model.trim="draft.gender" maxlength="40" placeholder="男 / 女 / 其他"></label>
              <label>年龄<input v-model.trim="draft.age" maxlength="40" placeholder="16 岁"></label>
              <label>生日<input v-model.trim="draft.birthday" maxlength="10" placeholder="12-28（月-日）"></label>
              <label>身高<input v-model.trim="draft.height" maxlength="20" placeholder="172 cm"></label>
              <label>体重<input v-model.trim="draft.weight" maxlength="20" placeholder="62 kg"></label>
              <label>物种<input v-model.trim="draft.species" maxlength="120" placeholder="兽人 / 人类"></label>
              <label>职业<input v-model.trim="draft.occupation" maxlength="120" placeholder="学生"></label>
            </div>
            <label>外观<textarea v-model="draft.appearance" rows="3" maxlength="4000" placeholder="毛色、眼睛、体型、常穿的装扮…"></textarea></label>
            <label>性格<textarea v-model="draft.personality" rows="3" maxlength="4000" placeholder="说话方式、脾气、习惯…"></textarea></label>
            <label>喜好<input v-model.trim="draft.likes" maxlength="1000" placeholder="爱吃的东西、爱好"></label>
            <label>角色档案<textarea v-model="draft.biography" rows="8" maxlength="20000"></textarea></label>
            <label>分类<input v-model.trim="draft.category" maxlength="80"></label>
            <label>标签<input v-model.trim="draft.tags" maxlength="250" placeholder="用顿号分隔"></label>
            <label class="check"><input v-model="draft.archived" type="checkbox">归档角色</label>
            <label class="check"><input v-model="draft.published" type="checkbox" :disabled="draft.archived">保存后公开此角色</label>
            <button class="primary"><Icon name="upload" /> 保存角色</button>
          </fieldset>
          <div v-if="draft.id" class="toolbar">
            <button type="button" :disabled="busy" @click="loadCharacterHistory"><Icon name="history" /> 查看历史版本</button>
            <button v-if="draft.id" type="button" class="danger" :disabled="busy" @click="deleteCharacter()"><Icon name="trash" /> 删除角色</button>
          </div>
          <ul v-if="characterHistory.length">
            <li v-for="version in characterHistory" :key="version.id">
              <button type="button" :disabled="busy"
                @click="draft = { ...version.content, id: draft.id, published: false }">
                载入 {{ new Date(version.createdAt).toLocaleString() }} 的内容为草稿
              </button>
            </li>
          </ul>
          <p v-if="notice" role="status">{{ notice }}</p>
        </form>
      </div>
      <AdminForumPanel v-if="signedIn" />
      <CommunityPanel v-if="signedIn" mode="reports" />
      <MediaPanel v-if="signedIn" :characters="records" admin />
      <VisitorPanel v-if="signedIn" moderation />
      <SitePanel v-if="signedIn" admin />
      <WorldPanel v-if="signedIn" :characters="records" admin />
      <RelationGraph v-if="signedIn" :edges="edges" :revision="avatarRevision" :characters="records" admin @updated="edges = $event" />
    </template>
    <VisitorHome v-else-if="viewedVisitor" :name="viewedVisitor" />
    <template v-else-if="mine">
      <header class="page-head me-head">
        <div class="me-head-icon" aria-hidden="true"><Icon name="user" /></div>
        <div><h1>我的</h1><p>你的收藏、点赞与松界足迹。</p></div>
      </header>
      <a class="me-privacy-link" href="/privacy"><Icon name="shield" /><span><strong>隐私设置</strong><small>单独管理资料可见、关系公开与浏览足迹</small></span><Icon name="arrow" /></a>
      <SignIn />
      <GrowthPanel />
      <VisitorPanel profile />
      <CommunityPanel v-if="sessionName" mode="space" :name="sessionName" />
      <CommunityPanel v-if="sessionName" mode="blocks" />
      <ViewingHistory v-if="sessionName" />
    </template>
    <template v-else-if="calendarPage">
      <header class="page-head calendar-head">
        <div class="me-head-icon" aria-hidden="true"><Icon name="calendar" /></div>
        <div><h1>松界日历</h1><p>节日、农历节气，还有每一位角色的生日。</p></div>
      </header>
      <CalendarPanel :characters="records" />
    </template>
    <template v-else-if="messagesPage">
      <MessagePanel />
    </template>
    <template v-else-if="aboutPage">
      <AboutPage :title="siteTitle" />
    </template>
    <template v-else-if="privacyPage">
      <PrivacyPanel />
    </template>
    <template v-else-if="appearancePage">
      <AppearancePanel />
    </template>
    <template v-else-if="ocPage">
      <header class="page-head me-head">
        <div class="me-head-icon" aria-hidden="true"><Icon name="user" /></div>
        <div><h1>我的 OC</h1><p>上传自己的角色、写角色故事，还可以一键分享到论坛。</p></div>
      </header>
      <OcPanel />
    </template>
    <template v-else-if="quizPage">
      <p v-if="examPassed">你已通过入站答题。<a href="/forum">进入论坛</a></p>
      <template v-else>
      <header class="page-head me-head">
        <div class="me-head-icon" aria-hidden="true"><Icon name="sparkles" /></div>
        <div><h1>入站答题</h1><p>10 道随机题答对 7 道，解锁留言、回帖与投果，还能拿松果奖励。</p></div>
      </header>
      <QuizPanel />
      </template>
    </template>
    <template v-else-if="forum">
      <header class="page-head">
        <div class="me-head-icon" aria-hidden="true"><Icon name="chat" /></div>
        <div><h1>校友论坛</h1><p>发个帖子，和大家聊聊松界的故事。</p></div>
      </header>
      <p v-if="!sessionReady" class="oc-loading" role="status">正在确认登录状态…</p>
      <section v-else-if="!sessionName" class="panel oc-gate" aria-labelledby="forum-gate-title">
        <span class="oc-gate-icon" aria-hidden="true"><Icon name="lock" /></span>
        <h2 id="forum-gate-title">论坛只对登录访客开放</h2>
        <p>未登录时不能浏览帖子、发帖或回复。注册一个访客账号就能进来聊天了。</p>
        <a class="primary oc-gate-link" href="/me"><Icon name="arrow" /> 去登录 / 注册</a>
      </section>
      <ForumPanel v-else />
    </template>
    <template v-else-if="detailId">
      <CharacterDetail :id="detailId" />
    </template>
    <template v-else>
      <template v-if="!index">
        <section class="landing">
          <HomeGlobe class="landing-art" />
          <div class="landing-copy">
            <p class="landing-eyebrow">PineVerse · 松界</p>
            <h1>让每一个角色<br>都有属于自己的世界</h1>
            <p class="landing-lede">新一代角色档案站。<br>从一句设定到一条故事，把脑海里的世界一点点建成真的。</p>
            <div class="landing-actions">
              <a class="landing-cta" href="/characters">免费体验 <span aria-hidden="true">→</span></a>
              <a class="landing-link" href="/characters#world"><span class="landing-play" aria-hidden="true">▶</span>了解松界</a>
            </div>
            <dl class="landing-stats">
              <div><dt>{{ records.length ? records.length + '+' : '—' }}</dt><dd>位居民<br>在此生活</dd></div>
              <div><dt>{{ groupCount || '—' }}</dt><dd>个归属<br>各有各的班级</dd></div>
              <div><dt>24/7</dt><dd>随时<br>翻阅档案</dd></div>
            </dl>
          </div>
          <p class="landing-side" aria-hidden="true">MORE<br>STORIES<br><span>A WARMER<br>WORLD</span></p>
          <p class="landing-corner" aria-hidden="true">HUMAN<br>CHARACTERS<br><span>FOR A<br>BETTER WORLD</span></p>
        </section>

        <nav class="quick-entries home-block" aria-label="快捷入口">
          <a v-for="(entry, i) in homeEntries" :key="entry.title" class="entry-card" :href="entry.href" :title="entry.title + '：' + entry.desc" :style="{ '--i': i }">
            <span class="entry-icon"><Icon :name="entry.icon" /></span>
            <strong>{{ entry.title }}</strong><p>{{ entry.desc }}</p><span class="entry-arrow" aria-hidden="true">↗</span>
          </a>
        </nav>

        <div class="home-block home-cal-block">
          <HomeCalendar />
        </div>

        <section class="catalog home-block" aria-labelledby="catalog-title">
          <div class="section-heading">
            <h2 id="catalog-title">精选角色</h2>
            <a v-if="records.length" class="see-all" href="/characters">全部角色 <Icon name="arrow" /></a>
          </div>
          <p v-if="!error && !shown.length" class="panel empty">{{ records.length ? '未找到匹配的角色。' : '还没有公开的角色。' }}</p>
          <ul v-else class="cards">
            <li v-for="(item, i) in homeFeatured" :key="item.id" :style="{ '--i': i }">
              <a class="panel card" :href="'/characters/' + item.id" :title="'查看 ' + item.name + ' 的完整档案'"><strong><Avatar :name="item.name" :id="item.id" />{{ item.name }}</strong><small v-if="item.pinned" class="pin-label">置顶</small><small v-else-if="item.mine" class="pin-label mine-label">我的 OC</small><p v-if="item.summary">{{ item.summary }}</p><small v-if="item.category || item.tags">{{ [item.category, item.tags].filter(Boolean).join(" · ") }}</small><span class="card-arrow" aria-hidden="true">↗</span></a>
            </li>
          </ul>
        </section>

        <section v-if="records.length" class="home-block" aria-label="今日 OC 闪卡">
          <OcCarousel :items="records" />
        </section>
      </template>
      <template v-else>
        <nav class="tabs" aria-label="角色区导航">
          <button v-for="item in sectionTabs" :key="item.key" type="button" :title="({ roster: '浏览全部公开角色', ranking: '热度榜与评分榜', relations: '查看角色之间的关系连线', draw: '随机抽取一位角色与小事件', gallery: '浏览角色与作品的图片', world: '故事、时间线与世界观档案', map: '查看松界校园互动地图' } as Record<string,string>)[item.key]" :aria-pressed="tab === item.key" @click="tab = item.key"><Icon :name="item.icon" />{{ item.label }}</button>
        </nav>
        <section v-if="tab === 'roster'" class="tab-page" aria-label="角色名录">
          <RosterPanel :characters="records" />
        </section>
        <div v-else-if="tab === 'ranking'" class="tab-page ranking-tab">
          <RankingPanel />
          <CommunityPanel mode="creators" class="ranking-creators" />
        </div>
        <div v-else-if="tab === 'relations'" class="tab-page">
          <RelationGraph :edges="edges" :characters="records" />
        </div>
        <section v-else-if="tab === 'draw'" class="tab-page panel character-draw" aria-labelledby="draw-title">
          <h2 id="draw-title"><Icon name="sparkles" /> 随机抽角色与事件</h2>
          <p v-if="!records.length">有角色公开后就可以抽签。</p>
          <template v-else>
            <button class="primary" type="button" title="随机抽取一位 OC 和小事件" @click="drawCharacter"><Icon name="sparkles" /> {{ drawn ? '再抽一次' : '抽一位角色' }}</button>
            <div class="draw-result" aria-live="polite">
              <a v-if="drawn" :href="'/characters/' + drawn.id">
                <Avatar :name="drawn.name" :id="drawn.id" /> {{ drawn.name }}
              </a>
              <p v-if="drawnEvent">{{ drawnEvent }}</p>
              <blockquote v-if="drawnQuote"><Icon name="logo" /> {{ drawnQuote }}</blockquote>
            </div>
          </template>
        </section>
        <DiscoveryFeed v-else-if="tab === 'discover'" />
        <div v-else-if="tab === 'gallery'" class="tab-page">
          <MediaPanel />
        </div>
        <div v-else-if="tab === 'world'" class="tab-page">
          <WorldPanel />
        </div>
        <div v-else class="tab-page">
          <QinglanMap />
        </div>
      </template>
    </template>
  </main>
  </div>
  <footer class="wrap">
    <nav v-if="pageKind === 'roster'" class="foot-nav" aria-label="页脚快捷导航">
      <a href="/" title="首页"><Icon name="home" /></a>
      <a href="/characters" title="角色名录"><Icon name="users" /></a>
      <a href="/calendar" title="松界日历"><Icon name="calendar" /></a>
      <a href="/forum" title="校友论坛"><Icon name="chat" /></a>
      <a href="/messages" title="私信"><Icon name="user" /></a>
      <a href="/me" title="我的"><Icon name="settings" /></a>
      <a href="/privacy" title="隐私设置"><Icon name="shield" /></a>
    </nav>
    <p class="foot-copy">松界 PineVerse <span>V0.1.0</span> · <a class="foot-about" href="/about">关于我们</a></p>
  </footer>
  <ToastHost />
</template>

