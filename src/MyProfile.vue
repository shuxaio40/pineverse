<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { json, request } from './request'
import Icon from './Icon.vue'
import LevelBadge from './LevelBadge.vue'
import { shareViewingHistory } from './session'
import { level as myLevel } from './economy'
import { displayName, loadRemarks } from './names'
import { syncSharedHistory } from './viewing-history'
import VisitorAvatar from './VisitorAvatar.vue'
import OcPanel from './OcPanel.vue'
import Avatar from './Avatar.vue'
type Character = { id: string; name: string; summary?: string; category?: string }
type Story = { id: string; title: string; characterId?: string | null }
const storyHref = (story: Story) => story.characterId
  ? '/characters/' + story.characterId + '#story-' + story.id
  : '/characters?entry=' + story.id + '#world'
const brief = (text?: string) => (text || '还没有简介').replace(/\s+/g, ' ').slice(0, 46) + (text && text.length > 46 ? '…' : '')
type Profile = {
  friendId: string; publicActivity: boolean; publicFollowing: boolean; publicFollowers: boolean; publicHistory: boolean; customFriendId: string; gender: string; region: string; name: string; bio: string; discoverable: boolean; following: string[]; followers: string[]
  binding?: { method: string; qqEmail: string; phone: string }
  liked: Character[]; comments: { id: string; body: string; status: string; character: Character }[]
  storyComments: { id: string; body: string; status: string; entry: Story }[]
}
type ImageKind = 'avatar' | 'background'
const props = defineProps<{ favorites?: Character[]; stories?: Story[] }>()
const profile = ref<Profile>()
const reactionTab = ref<'favorites' | 'liked'>('favorites')
const status = ref('')
const version = ref(Date.now())
const missingAvatar = ref(false)
const missingBackground = ref(false)
const busy = ref(false)
const mutual = computed(() => profile.value?.following.filter(name => profile.value?.followers.includes(name)) ?? [])
const bindingLabel = computed(() => profile.value?.binding?.method === 'qq' ? 'QQ 邮箱 + 手机号'
  : profile.value?.binding?.method === 'wechat' ? '微信扫码 + 手机号' : '未绑定（早期账号）')

/* 图片放大预览 / 裁剪 */
const lightbox = ref<ImageKind | null>(null)
const previewCanvas = ref<HTMLCanvasElement>()
const previewBitmap = ref<ImageBitmap>()
const zoom = ref(1)
const panX = ref(50)
const panY = ref(50)
const previewBox = ref<HTMLElement>()
const previewAspect = ref(1) // 目标宽高比：背景 3:4，头像 1:1
let previewDrag: { pointer: number; x: number; y: number; startX: number; startY: number } | undefined
/* 画布即最终输出：按目标比例 cover 取景，所见即所得 */
function paint() {
  const canvas = previewCanvas.value
  const bitmap = previewBitmap.value
  if (!canvas || !bitmap) return
  const width = lightbox.value === 'background' ? 1125 : 1600
  const height = Math.max(1, Math.round(width / previewAspect.value))
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  const scale = Math.max(width / bitmap.width, height / bitmap.height) * zoom.value
  const drawW = bitmap.width * scale
  const drawH = bitmap.height * scale
  const offsetX = (drawW - width) * panX.value / 100
  const offsetY = (drawH - height) * panY.value / 100
  const context = canvas.getContext('2d')!
  context.clearRect(0, 0, width, height)
  context.drawImage(bitmap, -offsetX, -offsetY, drawW, drawH)
}
async function renderPreview() {
  for (let attempt = 0; attempt < 5; attempt++) {
    await nextTick()
    if (previewCanvas.value && previewBitmap.value) { paint(); return }
    await new Promise(resolve => setTimeout(resolve, 40))
  }
}
watch([zoom, panX, panY], paint)
function startDrag(event: PointerEvent) {
  if (event.button !== 0 || !previewBox.value) return
  previewBox.value.setPointerCapture(event.pointerId)
  previewDrag = { pointer: event.pointerId, x: event.clientX, y: event.clientY, startX: panX.value, startY: panY.value }
}
function moveDrag(event: PointerEvent) {
  if (!previewDrag || previewDrag.pointer !== event.pointerId || !previewBox.value) return
  const rect = previewBox.value.getBoundingClientRect()
  panX.value = Math.max(0, Math.min(100, previewDrag.startX - (event.clientX - previewDrag.x) / rect.width * 100))
  panY.value = Math.max(0, Math.min(100, previewDrag.startY - (event.clientY - previewDrag.y) / rect.height * 100))
}
function stopDrag() { previewDrag = undefined }
function wheelZoom(event: WheelEvent) {
  if (event.deltaY === 0) return
  zoom.value = Math.max(1, Math.min(4, Math.round((zoom.value - Math.sign(event.deltaY) * .1) * 10) / 10))
  stopDrag()
}
function closeLightbox() {
  lightbox.value = null
  previewBitmap.value?.close()
  previewBitmap.value = undefined
  stopDrag()
}
async function openLightbox(kind: ImageKind) {
  closeLightbox()
  lightbox.value = kind
  zoom.value = 1
  panX.value = panY.value = 50
  status.value = ''
  if (kind === 'background') {
    previewAspect.value = 1125 / 633
  } else {
    previewAspect.value = 1
  }
  try {
    const response = await fetch('/api/visitor/profile/' + kind + '?v=' + Date.now())
    if (!response.ok) throw new Error('还没有图片，点下方按钮上传一张吧')
    const blob = await response.blob()
    previewBitmap.value = await createImageBitmap(blob)
    void renderPreview()
  } catch (error) {
    status.value = error instanceof Error ? error.message : '无法打开图片'
  }
}
onUnmounted(closeLightbox)

function run(task: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  status.value = ''
  void task().catch(error => { status.value = (error as Error).message }).finally(() => { busy.value = false })
}
type SocialStat = { following: number; followers: number; likes: number; posts: number }
const socialStats = ref<Record<string, SocialStat>>({})
async function load() {
  profile.value = await request<Profile>('/api/visitor/profile')
  const names = [...(profile.value?.following ?? []), ...(profile.value?.followers ?? [])]
  if (names.length) {
    try { socialStats.value = await request<Record<string, SocialStat>>('/api/visitor/social-stats?names=' + encodeURIComponent([...new Set(names)].join(','))) }
    catch { socialStats.value = {} }
  }
  void loadRemarks()
}
onMounted(() => run(load))
const form = ref({ name: '', bio: '', discoverable: false, friendId: '', gender: '', region: '', publicActivity: false, publicFollowing: false, publicFollowers: false, publicHistory: false })
function openEdit() {
  if (!profile.value) return
  form.value = { name: profile.value.name, bio: profile.value.bio, discoverable: profile.value.discoverable, friendId: profile.value.customFriendId, gender: profile.value.gender, region: profile.value.region, publicActivity: profile.value.publicActivity, publicFollowing: profile.value.publicFollowing, publicFollowers: profile.value.publicFollowers, publicHistory: profile.value.publicHistory }
  status.value = ''
  editOpen.value = true
}
function saveProfile() {
  if (!profile.value) return
  const { name } = form.value
  run(async () => {
    await request('/api/visitor/profile', json('PUT', { ...form.value, name: name.trim() }))
    await load()
    shareViewingHistory.value = form.value.publicHistory
    if (form.value.publicHistory && profile.value) await syncSharedHistory(profile.value.name)
    status.value = '资料已保存'
    editOpen.value = false
    window.dispatchEvent(new Event('pine-profile'))
  })
}
const editOpen = ref(false)
const socialTab = ref<'following' | 'followers' | 'friends' | 'comments' | 'oc'>('following')
function showSocial(tab: typeof socialTab.value) {
  socialTab.value = tab
  void nextTick(() => document.getElementById(tab === 'oc' ? 'profile-oc' : tab === 'following' ? 'profile-social' : tab === 'comments' ? 'profile-social-comments' : 'profile-social-list')?.scrollIntoView({ block: 'nearest' }))
}
async function copyFriendId() {
  if (!profile.value) return
  try { await navigator.clipboard.writeText(profile.value.friendId); status.value = '好友 ID 已复制' }
  catch { status.value = '无法自动复制，请从个人资料中复制好友 ID' }
}
function follow(name: string, follow: boolean) {
  run(async () => {
    await request('/api/visitor/follow', json('PUT', { name, follow }))
    await load()
  })
}
async function uploadBlob(blob: Blob, kind: ImageKind) {
  await request('/api/visitor/profile/' + kind, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: blob })
  if (kind === 'avatar') missingAvatar.value = false
  else missingBackground.value = false
  version.value = Date.now()
  status.value = '图片已保存'
  window.dispatchEvent(new Event('pine-avatar'))
}
function pickImage(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || !lightbox.value) return
  run(async () => {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
      throw new Error('请选择 10 MB 以内的 JPG、PNG 或 WebP')
    }
    previewBitmap.value?.close()
    previewBitmap.value = await createImageBitmap(file)
    void renderPreview()
    zoom.value = 1
    panX.value = panY.value = 50
    status.value = '调整好大小和位置后点「应用并保存」'
  })
}
function canvasBlob(): Promise<Blob | null> {
  const canvas = previewCanvas.value
  if (!canvas) return Promise.resolve(null)
  return new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .92))
}
function applyImage() {
  const kind = lightbox.value
  if (!previewBitmap.value || !kind || !previewCanvas.value) return
  run(async () => {
    const blob = await canvasBlob()
    if (!blob) throw new Error('无法处理图片')
    await uploadBlob(blob, kind)
    closeLightbox()
  })
}
async function downloadImage() {
  const kind = lightbox.value
  if (!previewBitmap.value || !kind) return
  const blob = await canvasBlob()
  if (!blob) return
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = (kind === 'avatar' ? 'my-avatar' : 'my-background') + '.jpg'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
</script>
<template>
  <section class="panel world-panel my-profile-panel">
    <h2><Icon name="user" /> 我的主页</h2>
    <p v-if="status && !lightbox" role="status">{{ status }}</p>
    <template v-if="profile">
      <div class="profile-header">
      <div class="my-identity-card">
        <button type="button" class="my-avatar-button" :aria-label="'放大查看头像：' + profile.name" @click="openLightbox('avatar')">
          <img v-if="!missingAvatar" class="my-avatar" :src="'/api/visitor/profile/avatar?v=' + version" alt="访客头像" @error="missingAvatar = true">
          <span v-else class="my-avatar" aria-hidden="true">{{ Array.from(profile.name)[0] }}</span>
          <span class="avatar-zoom" aria-hidden="true"><Icon name="search" /></span>
        </button>
        <div class="my-identity-info">
          <div class="my-name-row">
            <strong>{{ profile.name }}<LevelBadge :level="myLevel?.level" size="md" /></strong>
            <button type="button" class="profile-icon-action" aria-label="修改资料" title="修改资料" @click="openEdit"><Icon name="edit" /></button>
          </div>
          <div class="profile-id-line">
            <small @dblclick="copyFriendId">ID {{ profile.friendId }}</small>
            <button type="button" class="profile-icon-action" aria-label="复制好友 ID" title="复制好友 ID" @click="copyFriendId"><Icon name="copy" /></button>
          </div>
          <p v-if="profile.gender || profile.region" class="profile-id-line">{{ [profile.gender, profile.region].filter(Boolean).join(' · ') }}</p>
          <p v-if="profile.bio" class="my-bio">{{ profile.bio }}</p>
          <p v-else class="muted">还没有简介，点「修改资料」写一句吧。</p>
        </div>
      </div>

      <button type="button" class="my-profile" aria-label="放大查看主页背景" @click="openLightbox('background')">
        <img v-if="!missingBackground" class="my-cover" :src="'/api/visitor/profile/background?v=' + version" alt="主页背景" @error="missingBackground = true">
        <span class="my-cover-hint">查看背景</span>
      </button>
      </div>
      <nav class="profile-stats" aria-label="个人统计">
        <button type="button" :aria-pressed="socialTab === 'following'" @click="showSocial('following')"><strong>{{ profile.following.length }}</strong><span><Icon name="user" /> 关注</span></button>
        <button type="button" :aria-pressed="socialTab === 'followers'" @click="showSocial('followers')"><strong>{{ profile.followers.length }}</strong><span><Icon name="users" /> 粉丝</span></button>
        <button type="button" :aria-pressed="socialTab === 'friends'" @click="showSocial('friends')"><strong>{{ mutual.length }}</strong><span><Icon name="relation" /> 好友</span></button>
        <button type="button" :aria-pressed="socialTab === 'comments'" @click="showSocial('comments')"><strong>{{ profile.comments.length + (profile.storyComments?.length ?? 0) }}</strong><span><Icon name="chat" /> 评论</span></button>
        <button type="button" :aria-pressed="socialTab === 'oc'" @click="showSocial('oc')"><Icon name="star" /> 我的 OC</button>
      </nav>
      <div v-if="socialTab === 'oc'" id="profile-oc"><OcPanel /></div>
      <div class="profile-binding">
        <span><Icon name="shield" /> 注册绑定：{{ bindingLabel }}</span>
        <span v-if="profile.binding?.qqEmail"><Icon name="mail" /> {{ profile.binding.qqEmail }}</span>
        <span v-if="profile.binding?.phone"><Icon name="lock" /> {{ profile.binding.phone }}</span>
        <a href="/privacy"><Icon name="settings" /> 管理隐私设置</a>
      </div>


      <div class="profile-columns">
        <div id="profile-social" class="profile-card" v-show="socialTab === 'following'">
          <p v-if="!profile.following.length" class="muted">还没有关注。</p>
          <ul class="social-list"><li v-for="name in profile.following" :key="name">
            <a class="visitor-list-link" :href="'/me?visitor=' + encodeURIComponent(name)"><VisitorAvatar :name="name" /><strong>{{ displayName(name) }}</strong></a>
            <span class="social-stats"><span><Icon name="user" />{{ socialStats[name]?.following ?? 0 }}</span><span><Icon name="like" />{{ socialStats[name]?.likes ?? 0 }}</span><span><Icon name="chat" />{{ socialStats[name]?.posts ?? 0 }}</span></span>
            <button type="button" :disabled="busy" @click="follow(name, false)">取消关注</button>
          </li></ul>
        </div>
        <div v-if="socialTab === 'followers' || socialTab === 'friends'" id="profile-social-list" class="profile-card" tabindex="-1">
          <h3>{{ socialTab === 'followers' ? '粉丝列表' : '好友列表' }}</h3>
          <ul class="social-list">
            <li v-for="name in socialTab === 'followers' ? profile.followers : mutual" :key="name">
              <a class="visitor-list-link" :href="'/me?visitor=' + encodeURIComponent(name)"><VisitorAvatar :name="name" /><strong>{{ displayName(name) }}</strong></a>
              <span class="social-stats"><span><Icon name="user" />{{ socialStats[name]?.following ?? 0 }}</span><span><Icon name="like" />{{ socialStats[name]?.likes ?? 0 }}</span><span><Icon name="chat" />{{ socialStats[name]?.posts ?? 0 }}</span></span>
              <button v-if="!profile.following.includes(name)" type="button" :disabled="busy" @click="follow(name, true)">加好友</button>
              <span v-else class="friend-badge"><Icon name="check" /> 好友</span>
            </li>
          </ul>
          <p v-if="!(socialTab === 'followers' ? profile.followers : mutual).length">暂无成员。</p>
        </div>
        <div v-if="socialTab === 'comments'" class="profile-card reaction-card">
          <h3><Icon name="bookmark" /> 收藏与点赞</h3>
          <div class="reaction-tabs" role="tablist" aria-label="收藏与点赞">
            <button type="button" role="tab" :aria-selected="reactionTab === 'favorites'" :class="{ on: reactionTab === 'favorites' }" @click="reactionTab = 'favorites'">
              <Icon name="bookmark" /> 收藏 <span class="me-count">{{ (props.favorites?.length ?? 0) + (props.stories?.length ?? 0) }}</span>
            </button>
            <button type="button" role="tab" :aria-selected="reactionTab === 'liked'" :class="{ on: reactionTab === 'liked' }" @click="reactionTab = 'liked'">
              <Icon name="like" /> 点赞 <span class="me-count">{{ profile.liked.length }}</span>
            </button>
          </div>
          <ul v-if="reactionTab === 'favorites'" class="reaction-list">
            <li v-for="item in props.favorites ?? []" :key="item.id" class="reaction-item">
              <a :href="'/characters/' + item.id" class="reaction-link">
                <Avatar :name="item.name" :id="item.id" />
                <span class="reaction-text"><strong>{{ item.name }}</strong><small>{{ item.category || '角色' }} · {{ brief(item.summary) }}</small></span>
                <Icon name="arrow" />
              </a>
            </li>
            <li v-if="!(props.favorites ?? []).length && !(props.stories ?? []).length" class="muted">还没有收藏角色或故事，去角色名录逛逛吧。</li>
          </ul>
          <ul v-else class="reaction-list">
            <li v-for="item in profile.liked" :key="item.id" class="reaction-item">
              <a :href="'/characters/' + item.id" class="reaction-link">
                <Avatar :name="item.name" :id="item.id" />
                <span class="reaction-text"><strong>{{ item.name }}</strong><small>{{ item.category || '角色' }} · {{ brief(item.summary) }}</small></span>
                <Icon name="arrow" />
              </a>
            </li>
            <li v-if="!profile.liked.length" class="muted">暂无点赞。</li>
          </ul>
          <template v-if="reactionTab === 'favorites' && (props.stories ?? []).length">
            <h3 class="me-subtitle"><Icon name="bookmark" /> 收藏的故事</h3>
            <ul class="reaction-list">
              <li v-for="item in props.stories ?? []" :key="item.id" class="reaction-item">
                <a :href="storyHref(item)" class="reaction-link">
                  <span class="reaction-icon"><Icon name="bookmark" /></span>
                  <span class="reaction-text"><strong>{{ item.title }}</strong><small>点击打开故事原文</small></span>
                  <Icon name="arrow" />
                </a>
              </li>
            </ul>
          </template>
        </div>
        <div v-if="socialTab === 'comments'" class="profile-card" id="profile-social-comments">
          <h3><Icon name="chat" /> 我的评论 <span class="me-count">{{ profile.comments.length + (profile.storyComments?.length ?? 0) }}</span></h3>
          <ul><li v-for="note in profile.comments" :key="note.id">
            <a :href="'/characters/' + note.character.id">{{ note.character.name }}</a>
            · {{ note.status === 'approved' ? '已公开' : note.status === 'pending' ? '待审核' : '未公开' }}<p>{{ note.body }}</p>
          </li>
          <li v-for="note in profile.storyComments ?? []" :key="note.id">
            <a :href="storyHref(note.entry)">故事 · {{ note.entry.title }}</a>
            · {{ note.status === 'approved' ? '已公开' : note.status === 'pending' ? '待审核' : '未公开' }}<p>{{ note.body }}</p>
          </li></ul><p v-if="!profile.comments.length && !(profile.storyComments ?? []).length" class="muted">暂无评论。</p>
        </div>
      </div>
    </template>

    <!-- 放大预览与裁剪 -->
    <div v-if="lightbox" class="lb-mask" @click.self="closeLightbox">
      <div class="lb-dialog" role="dialog" aria-modal="true" :aria-label="lightbox === 'avatar' ? '头像预览' : '背景预览'">
        <div class="lb-head">
          <h3><Icon :name="lightbox === 'avatar' ? 'user' : 'image'" /> {{ lightbox === 'avatar' ? '头像' : '主页背景' }}预览</h3>
          <button type="button" class="icon-btn" aria-label="关闭" @click="closeLightbox"><Icon name="back" /> 关闭</button>
        </div>
        <div ref="previewBox" class="lb-stage" @wheel.prevent="wheelZoom"
             @pointerdown="startDrag" @pointermove="moveDrag" @pointerup="stopDrag" @pointercancel="stopDrag" @lostpointercapture="stopDrag">
          <canvas v-if="previewBitmap" ref="previewCanvas" class="lb-canvas" role="img" aria-label="预览图片"></canvas>
          <p v-else class="lb-empty">{{ status || '正在加载图片…' }}</p>
        </div>
        <div class="lb-controls">
          <label>放大（{{ zoom.toFixed(1) }} 倍）<input v-model.number="zoom" type="range" min="1" max="4" step=".1"></label>
          <label>水平<input v-model.number="panX" type="range" min="0" max="100"></label>
          <label>垂直<input v-model.number="panY" type="range" min="0" max="100"></label>
          <p class="muted">拖动图片调整位置，滚轮放大缩小。</p>
          <div class="toolbar">
            <label class="lb-upload"><Icon name="upload" /> {{ previewBitmap ? '更换' : '上传' }}{{ lightbox === 'avatar' ? '头像' : '背景' }}<input type="file" accept="image/jpeg,image/png,image/webp" @change="pickImage"></label>
            <button type="button" :disabled="busy || !previewBitmap" @click="downloadImage"><Icon name="arrow" /> 保存图片</button>
            <button type="button" class="primary" :disabled="busy || !previewBitmap" @click="applyImage"><Icon name="upload" /> 应用并保存</button>
          </div>
          <p v-if="status" role="status">{{ status }}</p>
        </div>
      </div>
    </div>

    <!-- 修改资料 -->
    <div v-if="editOpen && profile" class="lb-mask" @click.self="editOpen = false">
      <div class="lb-dialog edit-dialog" role="dialog" aria-modal="true" aria-label="修改资料">
        <div class="lb-head"><h3><Icon name="edit" /> 修改资料</h3>
          <button type="button" class="icon-btn" aria-label="关闭" @click="editOpen = false"><Icon name="back" /> 关闭</button>
        </div>
        <form class="editor" @submit.prevent="saveProfile">
          <label>昵称<input :value="form.name" readonly></label>
          <label>好友 ID<input v-model.trim="form.friendId" maxlength="24" placeholder="留空使用系统 ID"></label>
          <label>性别<select v-model="form.gender"><option value="">不填写</option><option>女</option><option>男</option><option>其他</option></select></label>
          <label>地区<input v-model.trim="form.region" maxlength="24" placeholder="可选，只填省份或城市"></label>
          <label>简介<textarea v-model="form.bio" maxlength="200"></textarea></label>
          <p class="muted"><Icon name="shield" /> 资料可见、关系公开与浏览足迹已移到 <a href="/privacy">隐私设置</a>。</p>
          <div class="toolbar"><button class="primary" :disabled="busy"><Icon name="upload" /> 保存资料</button></div>
          <p v-if="status" role="status">{{ status }}</p>
        </form>
      </div>
    </div>
  </section>
</template>
