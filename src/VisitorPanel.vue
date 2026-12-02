<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { json, request } from './request'
import MyProfile from './MyProfile.vue'
import RegisterFlow from './RegisterFlow.vue'
import LoginCaptcha from './LoginCaptcha.vue'
import Icon from './Icon.vue'
import LevelBadge from './LevelBadge.vue'
import { level as myLevel } from './economy'
import { setSession } from './session'
const props = defineProps<{ characterId?: string; moderation?: boolean; profile?: boolean }>()
const emit = defineEmits<{ interaction: [] }>()
type Note = { id: string; body: string; visitor: { name: string }; authorLevel?: number; status: string; character?: { name: string }; entry?: { id: string; title: string } }
type Reaction = { favorite: boolean; liked: boolean; rating: number | null }
type Interaction = { likes: number; rating: number | null; ratings: number; comments: Note[]; own: Reaction | null }
type Account = { name: string | null; favorites: { id: string; name: string; summary?: string; category?: string }[]; storyFavorites: { id: string; title: string; characterId?: string | null }[] }
const account = ref<Account>()
const state = ref<Interaction>()
const permissions = ref({ registration: false, simpleRegistration: false, reactions: false, comments: false })
const notes = ref<Note[]>([])
const name = ref('')
const password = ref('')
const body = ref('')
const rating = ref<number | null>(null)
const busy = ref(false)
type CaptchaPayload = { captchaId: string; captcha: number[] }
const captchaRef = ref<InstanceType<typeof LoginCaptcha>>()
const captchaPayload = ref<CaptchaPayload>({ captchaId: '', captcha: [] })
function onCaptchaUpdate(value: CaptchaPayload) { captchaPayload.value = value }
const registerOpen = ref(false)
const status = ref('')
const accountAvatar = ref(true)
const avatarVersion = ref(Date.now())
window.addEventListener('pine-avatar', () => { accountAvatar.value = true; avatarVersion.value++ })
window.addEventListener('pine-profile', () => { void load() })
const endpoint = '/api/characters/' + props.characterId + '/interaction'
async function load() {
  if (props.moderation) { notes.value = await request('/api/admin/comments'); return }
  const [identity, site] = await Promise.all([request<Account>('/api/visitor/me'), request<typeof permissions.value>('/api/site')])
  account.value = identity
  setSession(identity.name)
  permissions.value = site
  if (props.characterId) {
    state.value = await request<Interaction>(endpoint)
    rating.value = state.value?.own?.rating ?? null
  }
}
async function run(task: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  status.value = ''
  try { await task() }
  catch (error) { status.value = (error as Error).message }
  finally { busy.value = false }
}
onMounted(() => run(load))
function login() {
  return run(async () => {
    try {
      const saved = await request<{ name: string }>(registerOpen.value ? '/api/visitor/signup' : '/api/visitor/login', json('POST', {
        name: name.value, password: password.value,
        captchaId: captchaPayload.value.captchaId, captcha: captchaPayload.value.captcha,
      }))
      if (registerOpen.value) { registerOpen.value = false; status.value = '注册成功，欢迎来到松界' }
      password.value = ''
      setSession(saved.name)
      await load()
      window.dispatchEvent(new Event('pine-avatar'))
    } catch (error) {
      captchaRef.value?.refresh()
      throw error
    }
  })
}
function onRegistered(registeredName: string) {
  registerOpen.value = false
  setSession(registeredName)
  status.value = '注册成功，欢迎来到松界'
  void load().then(() => window.dispatchEvent(new Event('pine-avatar')))
}
function logout() { return run(async () => {
  await request('/api/visitor/logout', { method: 'POST' })
  setSession(null)
  await load()
  window.dispatchEvent(new Event('pine-avatar'))
}) }
function react(changes: Partial<Reaction>) {
  return run(async () => {
    const current = state.value?.own ?? { liked: false, favorite: false, rating: null }
    await request(endpoint, json('PUT', { ...current, ...changes }))
    emit('interaction')
    await load()
  })
}
function comment() {
  return run(async () => {
    const result = await request<{ message: string }>(endpoint + '/comments', json('POST', { body: body.value }))
    body.value = ''
    status.value = result.message
  })
}
function moderate(id: string, status: string) {
  return run(async () => {
    await request('/api/admin/comments/' + id, json('PUT', { status }))
    await load()
  })
}
</script>
<template>
  <section class="panel world-panel" :class="{ 'me-panel': profile }">
    <h2 v-if="!profile">{{ moderation ? '留言审核' : characterId ? '角色互动' : '访客账号与收藏' }}</h2>
    <p v-if="status" role="status">{{ status }}
      <a v-if="status.includes('答题')" href="/quiz">去答题 →</a>
    </p>
    <template v-if="moderation">
      <p v-if="!notes.length">暂无留言。</p>
      <article v-for="note in notes" :key="note.id">
        <strong>{{ note.entry ? '故事 · ' + note.entry.title : note.character?.name }} · {{ note.visitor.name }}</strong>
        <p>{{ note.body }}</p>
        <p>{{ ({ pending: '待审核', approved: '已公开', rejected: '已拒绝' } as Record<string,string>)[note.status] }}</p>
        <div class="toolbar">
          <button type="button" :disabled="busy || note.status === 'approved'" @click="moderate(note.id, 'approved')">批准公开</button>
          <button type="button" :disabled="busy || note.status === 'rejected'" @click="moderate(note.id, 'rejected')">拒绝或撤下</button>
        </div>
      </article>
    </template>
    <template v-else>
      <RegisterFlow v-if="registerOpen && permissions.registration && !permissions.simpleRegistration" @done="onRegistered" @close="registerOpen = false" />
      <form v-else-if="account && !account.name" class="editor me-login" @submit.prevent="login()">
        <fieldset :disabled="busy">
          <div class="me-login-mark" aria-hidden="true">
            <Icon name="user" />
          </div>
          <h3>{{ registerOpen ? '注册松界账号' : '登录松界' }}</h3>
          <p class="muted">登录后可以收藏角色、点赞、留言和装扮主页。</p>
          <label>访客昵称<input v-model.trim="name" required minlength="2" maxlength="24" autocomplete="username"></label>
          <label>访客密码<input v-model="password" type="password" required minlength="12" maxlength="128" :autocomplete="registerOpen ? 'new-password' : 'current-password'"></label>
          <LoginCaptcha ref="captchaRef" @update="onCaptchaUpdate" />
          <div class="toolbar">
            <button class="primary">{{ registerOpen ? '创建账号' : '登录' }}</button>
            <button v-if="permissions.registration" type="button" @click="registerOpen = !registerOpen">{{ registerOpen ? '返回登录' : '注册新账号' }}</button>
          </div>
          <p v-if="permissions.registration" class="muted me-login-hint">注册需绑定 QQ 邮箱或微信，并验证手机号。</p><p v-else class="muted me-login-hint">试用期间，请向站主领取访客账号。</p>
        </fieldset>
      </form>
      <template v-else-if="account?.name">
        <div class="me-account">
          <span class="me-account-mark" aria-hidden="true">
            <img v-if="accountAvatar" :src="'/api/visitor/profile/avatar?v=' + avatarVersion" alt="" @error="accountAvatar = false">
            <Icon v-else name="user" />
          </span>
          <div class="me-account-name"><strong>{{ account.name }}<LevelBadge :level="myLevel?.level" /></strong><small>松界访客</small></div>
          <button class="icon-btn me-logout" type="button" :disabled="busy" @click="logout">
            <Icon name="logout" />退出
          </button>
        </div>
        <MyProfile v-if="profile" :key="account.name" :favorites="account.favorites" :stories="account.storyFavorites ?? []" />
        <div v-if="state && permissions.reactions" class="me-block">
          <h3 class="me-block-title">
            <Icon name="like" />
            角色互动
          </h3>
          <div class="toolbar me-actions">
            <button type="button" :disabled="busy" :aria-pressed="state.own?.favorite ?? false" @click="react({ favorite: !state.own?.favorite })">
              <Icon name="bookmark" />
              {{ state.own?.favorite ? '取消收藏' : '收藏' }}
            </button>
            <button type="button" :disabled="busy" :aria-pressed="state.own?.liked ?? false" @click="react({ liked: !state.own?.liked })">
              <Icon name="like" />
              {{ state.own?.liked ? '取消点赞' : '点赞' }}
            </button>
            <label class="me-rating">
              <Icon name="star" />
              评分 <select v-model="rating" :disabled="busy" @change="react({ rating })">
                <option :value="null">未评分</option><option v-for="n in 5" :key="n" :value="n">{{ n }} 分</option>
              </select>
            </label>
          </div>
        </div>
        <form v-if="characterId && permissions.comments" class="editor" @submit.prevent="comment">
          <label>留言（审核后公开）<textarea v-model.trim="body" maxlength="1000" required></textarea></label>
          <button :disabled="busy">提交留言</button>
        </form>
      </template>
      <template v-if="state">
        <p class="me-stats">
          <span><Icon name="like" /> {{ state.likes }} 个点赞</span>
          <span><Icon name="star" /> {{ state.rating === null ? '暂无评分' : state.rating.toFixed(1) + ' 分（' + state.ratings + ' 人）' }}</span>
        </p>
        <h3><Icon name="chat" /> 公开留言</h3>
        <p v-if="!account?.name" class="me-locked"><Icon name="lock" /> 登录访客账号后才能查看角色留言，也能点赞和留言。</p>
        <template v-else>
          <p v-if="!state.comments.length">暂无公开留言。</p>
          <article v-for="note in state.comments" :key="note.id"><strong>{{ note.visitor.name }}<LevelBadge :level="note.authorLevel" /></strong><p>{{ note.body }}</p></article>
        </template>
      </template>
    </template>
  </section>
</template>
