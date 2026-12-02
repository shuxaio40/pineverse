<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import Icon from './Icon.vue'
import LevelBadge from './LevelBadge.vue'
import { json, request } from './request'
import { sessionName, sessionReady, shareViewingHistory } from './session'
import { syncSharedHistory } from './viewing-history'

type Profile = {
  name: string; bio: string; customFriendId: string; gender: string; region: string
  discoverable: boolean; publicActivity: boolean; publicFollowing: boolean
  publicFollowers: boolean; publicHistory: boolean; publicLikes: boolean; strangerLikes: boolean
  binding?: { method: string; qqEmail: string; phone: string }
}
type Block = { name: string; level?: number; kind: string }
const profile = ref<Profile>()
const form = ref({ discoverable: false, publicActivity: false, publicFollowing: false, publicFollowers: false, publicHistory: false, publicLikes: true, strangerLikes: true })
const blocks = ref<Block[]>([])
const status = ref('')
const busy = ref(false)

async function load() {
  if (!sessionName.value) { profile.value = undefined; blocks.value = []; return }
  try {
    const [data, blocked] = await Promise.all([
      request<Profile>('/api/visitor/profile'),
      request<Block[]>('/api/community/blocks'),
    ])
    profile.value = data
    blocks.value = blocked
  } catch (error) { status.value = error instanceof Error ? error.message : '无法加载隐私设置' }
}
function apply() {
  if (!profile.value) return
  form.value = {
    discoverable: profile.value.discoverable, publicActivity: profile.value.publicActivity,
    publicFollowing: profile.value.publicFollowing, publicFollowers: profile.value.publicFollowers,
    publicHistory: profile.value.publicHistory, publicLikes: profile.value.publicLikes,
    strangerLikes: profile.value.strangerLikes,
  }
}
async function save() {
  if (!profile.value || busy.value) return
  busy.value = true
  status.value = ''
  try {
    await request('/api/visitor/profile', json('PUT', {
      name: profile.value.name, bio: profile.value.bio, friendId: profile.value.customFriendId,
      gender: profile.value.gender, region: profile.value.region, ...form.value,
    }))
    await load()
    shareViewingHistory.value = form.value.publicHistory
    if (form.value.publicHistory && profile.value) await syncSharedHistory(profile.value.name)
    status.value = '隐私设置已保存'
    window.dispatchEvent(new Event('pine-profile'))
  } catch (error) { status.value = error instanceof Error ? error.message : '保存失败' }
  finally { busy.value = false }
}
async function unblock(name: string, kind: string) {
  if (busy.value) return
  busy.value = true
  status.value = ''
  try {
    const action = kind === 'hide' ? 'unhide' : kind === 'hide-history' ? 'unhide-history' : 'unblock'
    await request('/api/community/action', json('PUT', { kind: action, target: name }))
    await load()
    status.value = `已解除对 ${name} 的${kind === 'hide' ? '评论屏蔽' : kind === 'hide-history' ? '足迹隐藏' : '屏蔽'}`
  } catch (error) { status.value = error instanceof Error ? error.message : '解除失败' }
  finally { busy.value = false }
}

watch(profile, apply)
watch(sessionName, () => { void load() })
onMounted(() => { if (sessionReady.value) void load() })
</script>

<template>
  <section class="privacy-panel panel">
    <header class="privacy-head">
      <div><p class="eyebrow">PRIVACY &amp; SECURITY</p><h2><Icon name="shield" /> 隐私设置</h2><p>决定谁能看到你的资料、关系、点赞与足迹。</p></div>
      <a class="privacy-back" href="/me"><Icon name="back" /> 返回我的</a>
    </header>

    <p v-if="!sessionReady" class="muted" role="status">正在确认登录状态…</p>
    <p v-else-if="!sessionName" class="privacy-gate"><Icon name="lock" /> <a href="/me">登录访客账号</a>后才能管理隐私设置。</p>

    <form v-else-if="profile" class="privacy-form" @submit.prevent="save">
      <fieldset :disabled="busy">
        <div class="privacy-group">
          <h3><Icon name="user" /> 资料可见</h3>
          <label class="privacy-toggle">
            <span><strong>允许被搜索</strong><small>已登录访客可以通过昵称找到你</small></span>
            <input v-model="form.discoverable" type="checkbox"><i aria-hidden="true"></i>
          </label>
        </div>

        <div class="privacy-group">
          <h3><Icon name="users" /> 关系与互动</h3>
          <label class="privacy-toggle">
            <span><strong>公开点赞与内容</strong><small>其他人可以在你的主页看到已公开的内容</small></span>
            <input v-model="form.publicActivity" type="checkbox"><i aria-hidden="true"></i>
          </label>
          <label class="privacy-toggle">
            <span><strong>公开关注列表</strong><small>展示你关注的人</small></span>
            <input v-model="form.publicFollowing" type="checkbox"><i aria-hidden="true"></i>
          </label>
          <label class="privacy-toggle">
            <span><strong>公开粉丝列表</strong><small>展示关注你的人</small></span>
            <input v-model="form.publicFollowers" type="checkbox"><i aria-hidden="true"></i>
          </label>
        </div>

        <div class="privacy-group">
          <h3><Icon name="like" /> 点赞隐私</h3>
          <label class="privacy-toggle">
            <span><strong>公开点赞我的人</strong><small>其他人能在创作榜看到给你点赞的用户名单</small></span>
            <input v-model="form.publicLikes" type="checkbox"><i aria-hidden="true"></i>
          </label>
          <label class="privacy-toggle">
            <span><strong>允许陌生人点赞</strong><small>关闭后只有互相关注的好友才能给你点赞</small></span>
            <input v-model="form.strangerLikes" type="checkbox"><i aria-hidden="true"></i>
          </label>
        </div>

        <div class="privacy-group">
          <h3><Icon name="history" /> 浏览足迹</h3>
          <label class="privacy-toggle">
            <span><strong>公开看过的公开内容</strong><small>只包含公开帖子与角色，不含访问过的人</small></span>
            <input v-model="form.publicHistory" type="checkbox"><i aria-hidden="true"></i>
          </label>
        </div>

        <div class="privacy-group">
          <h3><Icon name="lock" /> 黑名单与评论屏蔽</h3>
          <p class="muted privacy-hint">在别人的主页，点名字旁的设置按钮就能举报、拉黑、让 TA 取消关注，或对 TA 隐藏你的足迹。这里能看到并解除。</p>
          <p v-if="!blocks.length" class="muted">还没有屏蔽任何人。</p>
          <ul v-else class="privacy-blocks">
            <li v-for="block in blocks" :key="block.name + block.kind">
              <Icon :name="block.kind === 'block' ? 'lock' : block.kind === 'hide-history' ? 'history' : 'shield'" />
              <span><strong>{{ block.name }}<LevelBadge :level="block.level" /></strong><small>{{ block.kind === 'hide' ? '评论已屏蔽' : block.kind === 'hide-history' ? '看不到我的足迹' : '已加入黑名单' }}</small></span>
              <button type="button" :disabled="busy" @click="unblock(block.name, block.kind)">解除</button>
            </li>
          </ul>
        </div>

        <div class="privacy-group">
          <h3><Icon name="shield" /> 账号绑定</h3>
          <div class="privacy-binding">
            <span><Icon name="shield" /> {{ profile.binding?.method === 'qq' ? 'QQ 邮箱 + 手机号' : profile.binding?.method === 'wechat' ? '微信扫码 + 手机号' : '未绑定（早期账号）' }}</span>
            <span v-if="profile.binding?.qqEmail"><Icon name="mail" /> {{ profile.binding.qqEmail }}</span>
            <span v-if="profile.binding?.phone"><Icon name="lock" /> {{ profile.binding.phone }}</span>
          </div>
        </div>

        <div class="toolbar privacy-actions">
          <button class="primary" type="submit"><Icon name="check" /> 保存设置</button>
          <p v-if="status" role="status">{{ status }}</p>
        </div>
      </fieldset>
    </form>
  </section>
</template>
