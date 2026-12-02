<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { sessionName } from './session'
import { displayName, loadRemarks } from './names'
import { lastSeen } from './presence'
import { recordView } from './viewing-history'
import { json, request } from './request'
import CommunityPanel from './CommunityPanel.vue'
import UserManageMenu from './UserManageMenu.vue'
import Avatar from './Avatar.vue'
import VisitorAvatar from './VisitorAvatar.vue'
import Icon from './Icon.vue'
import LevelBadge from './LevelBadge.vue'
import { celebrate } from './feedback'

const props = defineProps<{ name: string }>()
type Story = { id: string; title: string; characterId?: string | null }
type Profile = {
  name: string; bio: string; level?: number; followed: boolean; followsViewer: boolean; isFriend: boolean; remark: string; likesReceived: number; myLikes: number; activityVisible: boolean; followingVisible: boolean; followersVisible: boolean; historyVisible: boolean; historyHidden: boolean; viewerHidHistory: boolean; likesVisible: boolean; likedUser: boolean; lastActive: string; history: { title: string; href: string; kind: string; characterId?: string }[];
  following: string[]; followers: string[]; levels?: Record<string, number>; liked: { id: string; name: string }[]; likedStories: Story[];
  posts: { id: string; title: string }[];
  comments: { id: string; body: string; character: { id: string; name: string } }[];
  storyComments: { id: string; body: string; entry: Story }[];
}
type SocialStat = { following: number; followers: number; likes: number; posts: number }
const profile = ref<Profile>()
const socialStats = ref<Record<string, SocialStat>>({})
const tabs = { posts: '帖子', likes: '点赞', following: '关注', followers: '粉丝', comments: '评论', history: '观看历史' }
const tab = ref<keyof typeof tabs>('posts')
const visibleTabs = computed(() => (Object.keys(tabs) as (keyof typeof tabs)[]).filter(key => {
  if (!profile.value) return false
  if (key === 'posts') return profile.value.activityVisible || Boolean(sessionName.value && sessionName.value !== profile.value.name)
  if (key === 'following') return profile.value.followingVisible
  if (key === 'followers') return profile.value.followersVisible
  if (key === 'history') return profile.value.historyVisible
  return profile.value.activityVisible && profile.value.likesVisible
}))
async function loadSocialStats() {
  const names = [...(profile.value?.following ?? []), ...(profile.value?.followers ?? [])]
  if (!names.length || !sessionName.value) return
  try {
    socialStats.value = await request<Record<string, SocialStat>>('/api/visitor/social-stats?names=' + encodeURIComponent([...new Set(names)].join(',')))
  } catch { socialStats.value = {} }
}
const tabIcons = { posts: 'chat', likes: 'like', following: 'user', followers: 'users', comments: 'quote', history: 'history' }
const counts = computed(() => ({
  posts: profile.value?.posts.length ?? 0,
  likes: (profile.value?.liked.length ?? 0) + (profile.value?.likedStories.length ?? 0),
  following: profile.value?.following.length ?? 0,
  followers: profile.value?.followers.length ?? 0,
  comments: (profile.value?.comments.length ?? 0) + (profile.value?.storyComments.length ?? 0),
  history: profile.value?.history.length ?? 0,
}))
const followed = ref(false)
const busy = ref(false)
const editingRemark = ref(false)
const remarkDraft = ref('')
function editRemark() {
  remarkDraft.value = profile.value?.remark ?? ''
  editingRemark.value = true
}
async function saveRemark() {
  if (!profile.value || busy.value) return
  busy.value = true
  try {
    const saved = await request<{ remark: string }>(prefix.value + '/remark', json('PUT', { remark: remarkDraft.value }))
    profile.value.remark = saved.remark
    editingRemark.value = false
    status.value = '备注已保存'
    void loadRemarks()
  } catch (reason) { status.value = reason instanceof Error ? reason.message : '备注保存失败' }
  finally { busy.value = false }
}
const storyLink = (story: Story) => story.characterId
  ? '/characters/' + story.characterId + '#story-' + story.id
  : '/characters?entry=' + story.id + '#world'
async function follow() {
  if (busy.value) return
  busy.value = true
  status.value = ''
  try {
    const next = !followed.value
    await request('/api/visitor/follow', json('PUT', { name: props.name, follow: next }))
    followed.value = next
    if (profile.value && !next) { profile.value.isFriend = false; profile.value.remark = ''; editingRemark.value = false }
    if (profile.value?.followersVisible && sessionName.value) {
      const me = sessionName.value
      profile.value.followers = next ? [...new Set([...profile.value.followers, me])] : profile.value.followers.filter(name => name !== me)
    }
    status.value = next ? '已关注' : '已取消关注'
  } catch (reason) { status.value = reason instanceof Error ? reason.message : '关注失败' }
  finally { busy.value = false }
}
const likeBusy = ref(false)
/* 资料卡点赞：只能加不能减，最多攒 10 个，和 QQ 名片赞一样 */
async function likeProfile(event: MouseEvent) {
  const anchor = event.currentTarget as HTMLElement | null
  if (!profile.value || likeBusy.value || !sessionName.value || sessionName.value === profile.value.name) return
  if (profile.value.myLikes >= 10) { celebrate(anchor, '已经赞满 10 个了'); return }
  likeBusy.value = true
  try {
    const saved = await request<{ likes: number; mine: number }>(prefix.value + '/like', json('POST', {}))
    profile.value.likesReceived = saved.likes
    profile.value.myLikes = saved.mine
    profile.value.likedUser = true
    celebrate(anchor, '已点赞')
  } catch (reason) { status.value = reason instanceof Error ? reason.message : '点赞失败' }
  finally { likeBusy.value = false }
}
function onManage(kind: string) {
  if (!profile.value) return
  if (kind === 'hide-history') profile.value.viewerHidHistory = true
  if (kind === 'unhide-history') profile.value.viewerHidHistory = false
  if (kind === 'unfollow-me') profile.value.followsViewer = false
  status.value = kind === 'hide-history' ? '已对 TA 隐藏你的足迹' : kind === 'unhide-history' ? '已恢复足迹可见' : '设置已更新'
}
const status = ref('正在加载主页…')
const prefix = computed(() => '/api/visitor/user/' + encodeURIComponent(props.name))
const missingAvatar = ref(false)
const missingCover = ref(false)

onMounted(async () => {
  try {
    profile.value = await request(prefix.value)
    followed.value = profile.value?.followed ?? false
    if (visibleTabs.value[0]) tab.value = visibleTabs.value[0]
    void loadRemarks()
    void loadSocialStats()
    if (profile.value) void recordView('用户', profile.value.name, '/me?visitor=' + encodeURIComponent(profile.value.name))
  }
  catch (reason) { status.value = reason instanceof Error ? reason.message : '无法查看这个主页' }
})
</script>

<template>
  <section class="panel my-profile-panel">
    <a href="/me"><Icon name="back" /> 返回我的主页</a>
    <p v-if="!profile" role="status">{{ status }}</p>
    <div v-else class="profile-header visitor-home">
      <div class="my-profile">
        <img v-if="!missingCover" class="my-cover" :src="prefix + '/background'" alt="" @error="missingCover = true">
      </div>
      <div class="my-identity-card">
        <img v-if="!missingAvatar" class="my-avatar" :src="prefix + '/avatar'" alt="" @error="missingAvatar = true">
        <span v-else class="my-avatar"><Icon name="user" /></span>
        <div class="my-identity-info">
          <div class="my-name-row">
            <h1>{{ displayName(profile.name) }}<LevelBadge :level="profile.level" size="md" /></h1>
            <button type="button" class="home-likes" :class="{ on: profile.myLikes > 0 }"
                    :disabled="likeBusy || !sessionName || sessionName === profile.name || profile.myLikes >= 10"
                    :title="profile.myLikes >= 10 ? '已经赞满 10 个了' : profile.myLikes ? '已赞 ' + profile.myLikes + ' 次，资料卡点赞不能取消' : '给 TA 点个赞（点了不能取消）'"
                    @click="likeProfile($event)"><Icon name="like" />{{ profile.likesReceived }}</button>
            <button v-if="profile.isFriend" class="profile-icon-action" type="button" aria-label="编辑好友备注" title="编辑好友备注" @click="editRemark"><Icon name="edit" /></button>
            <UserManageMenu v-if="sessionName && sessionName !== profile.name" :name="profile.name" :level="profile.level"
                            :follows-me="profile.followsViewer" :history-hidden="profile.viewerHidHistory"
                            @changed="onManage" />
          </div>
          <p class="home-presence"><span class="presence-dot" :class="{ on: lastSeen(profile.lastActive) === '在线' }" />{{ lastSeen(profile.lastActive) }}<template v-if="profile.bio"> · {{ profile.bio }}</template></p>
          <div class="home-actions">
            <button v-if="sessionName && sessionName !== profile.name" type="button" class="action-chip" :class="followed ? 'accept' : 'like'" :disabled="busy" :aria-pressed="followed" @click="follow"><Icon :name="followed ? 'check' : 'plus'" /> {{ followed ? '已关注' : '关注' }}</button>
            <a v-if="sessionName && sessionName !== profile.name" class="action-chip dm-chip" :href="'/messages?with=' + encodeURIComponent(profile.name)"><Icon name="chat" /> 发私信</a>
          </div>
        </div>
      </div>
    </div>
    <template v-if="profile">
      <form v-if="editingRemark" class="toolbar" @submit.prevent="saveRemark">
        <label>好友备注 <input v-model.trim="remarkDraft" maxlength="32" placeholder="仅自己可见，留空清除"></label>
        <button :disabled="busy">保存</button>
        <button type="button" @click="editingRemark = false">取消</button>
      </form>
      <p v-if="status && status !== '正在加载主页…'" role="status">{{ status }}</p>
      <section v-if="visibleTabs.length" class="visitor-activity">
        <nav class="toolbar" aria-label="主页内容">
          <button v-for="key in visibleTabs" :key="key" type="button" :aria-pressed="tab === key" @click="tab = key"><Icon :name="tabIcons[key]" /> {{ tabs[key] }} <strong>{{ counts[key] }}</strong></button>
        </nav>
        <ul v-if="tab === 'posts'">
          <li v-for="post in profile.posts" :key="post.id"><a :href="'/forum?post=' + post.id">{{ post.title }}</a></li>
          <li v-if="!profile.posts.length">暂无帖子。</li>
        </ul>
        <ul v-else-if="tab === 'likes'">
          <li v-for="item in profile.liked" :key="item.id"><a :href="'/characters/' + item.id">{{ item.name }}</a></li>
          <li v-for="story in profile.likedStories" :key="story.id"><a :href="storyLink(story)">{{ story.title }}</a></li>
          <li v-if="!profile.liked.length && !profile.likedStories.length">暂无点赞。</li>
        </ul>
        <ul v-else-if="tab === 'following' || tab === 'followers'" class="social-list">
          <li v-for="name in profile[tab]" :key="name">
            <a class="visitor-list-link" :href="'/me?visitor=' + encodeURIComponent(name)"><VisitorAvatar :name="name" /><strong>{{ displayName(name) }}<LevelBadge :level="profile.levels?.[name]" /></strong></a>
            <span class="social-stats"><span><Icon name="user" />{{ socialStats[name]?.following ?? 0 }}</span><span><Icon name="like" />{{ socialStats[name]?.likes ?? 0 }}</span><span><Icon name="chat" />{{ socialStats[name]?.posts ?? 0 }}</span></span>
          </li>
          <li v-if="!profile[tab].length">暂无成员。</li>
        </ul>
        <ul v-else-if="tab === 'history'">
          <li v-if="profile.historyHidden" class="visitor-history-hidden"><Icon name="lock" /> TA 已经对你隐藏了足迹。</li>
          <li v-for="item in profile.history" :key="item.href"><a class="visitor-list-link" :href="item.href"><Avatar v-if="item.characterId" :id="item.characterId" :name="item.title" /><Icon v-else name="chat" /> {{ item.title }}</a></li>
          <li v-if="!profile.history.length && !profile.historyHidden">暂无共享记录。</li>
        </ul>
        <ul v-else>
          <li v-for="item in profile.comments" :key="item.id"><a :href="'/characters/' + item.character.id">{{ item.character.name }}</a> · {{ item.body }}</li>
          <li v-for="item in profile.storyComments" :key="item.id"><a :href="storyLink(item.entry)">{{ item.entry.title }}</a> · {{ item.body }}</li>
          <li v-if="!profile.comments.length && !profile.storyComments.length">暂无评论。</li>
        </ul>
      </section>
      <p v-else class="muted">这位访客没有公开互动记录。</p>
      <div class="visitor-space">
        <CommunityPanel mode="space" :name="profile.name" />
      </div>
    </template>
  </section>
</template>
