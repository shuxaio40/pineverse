<script setup lang="ts">
import { recordView } from './viewing-history'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import Avatar from './Avatar.vue'
import PostAudience from './PostAudience.vue'
import Icon from './Icon.vue'
import MediaPanel from './MediaPanel.vue'
import VisitorPanel from './VisitorPanel.vue'
import { json, request } from './request'
import { daysUntilBirthday, formatBirthday, zodiacOf } from './calendar'
import { sessionName } from './session'
import { loadEconomy } from './economy'
import { celebrate } from './feedback'
import { playArrival } from './interactions'

type Character = {
  id: string; name: string; summary: string; category?: string; tags?: string; biography?: string
  alias?: string; gender?: string; age?: string; species?: string
  occupation?: string; artist?: string; personality?: string; appearance?: string; likes?: string
  birthday?: string; height?: string; weight?: string; ownerName?: string | null
}
type Story = { id: string; title: string; body: string; updatedAt: string }
type Row = { id: string; name: string }
type Tab = 'info' | 'gallery' | 'rights'

const props = defineProps<{ id: string }>()
const detail = ref<Character>()
const cover = ref<HTMLElement>()
const stories = ref<Story[]>([])
const rows = ref<Row[]>([])
const shareLink = ref('')
const shareOpen = ref(false)
const shareVisibility = ref('public')
const shareAudience = ref('')
const shareNote = ref('')
const site = ref({ registration: false, reactions: false, comments: false })
const error = ref('')
const loading = ref(true)
const keys: Tab[] = ['info', 'gallery', 'rights']
const hashTab = () => {
  const value = location.hash.slice(1)
  if (value === 'comments' || value === 'rights') return 'rights'
  return keys.includes(value as Tab) ? value as Tab : 'info'
}
function jumpTo(hash: string) {
  tab.value = hashTab()
  void nextTick(() => document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
}
watch(() => location.hash, () => { if (location.hash) jumpTo(location.hash.slice(1)) })
onMounted(() => { if (location.hash) void nextTick(() => jumpTo(location.hash.slice(1))) })
const tab = ref<Tab>(hashTab())
watch(tab, value => {
  const url = value === 'info' ? location.pathname : location.pathname + '#' + value
  history.replaceState(null, '', url)
})

const tabs: { key: Tab; label: string; icon: string; hint: string }[] = [
  { key: 'info', label: '基本信息', icon: 'user', hint: '档案、外观与性格' },
  { key: 'gallery', label: '图库', icon: 'image', hint: '这个角色的照片与作品' },
  { key: 'rights', label: '互动权限', icon: 'shield', hint: '可以对这个角色做什么' },
]

/* 资料表：只显示有内容的字段 */
const facts = computed(() => {
  const c = detail.value
  if (!c) return [] as [string, string][]
  const list: [string, string][] = [
    ['全名', c.name], ['别名', c.alias ?? ''], ['性别', c.gender ?? ''], ['年龄', c.age ?? ''],
    ['生日', birthdayText(c)], ['身高', c.height ?? ''], ['体重', c.weight ?? ''],
    ['物种', c.species ?? ''], ['职业', c.occupation ?? ''], ['班级 / 归属', c.category ?? ''],
    ['原画师', c.artist ?? ''],
  ]
  return list.filter(([, value]) => value.trim().length > 0)
})

/* 生日：公历日期 + 星座 + 倒计时 */
function birthdayText(character: Character) {
  const date = formatBirthday(character.birthday)
  if (!date) return ''
  const days = daysUntilBirthday(character.birthday)
  const tail = days === null ? '' : days === 0 ? ' · 就是今天' : ` · 还有 ${days} 天`
  return `${date} · ${zodiacOf(character.birthday)}${tail}`
}
const isBirthdayToday = computed(() => daysUntilBirthday(detail.value?.birthday) === 0)

const position = computed(() => rows.value.findIndex(row => row.id === props.id))
const previous = computed(() => position.value > 0 ? rows.value[position.value - 1] : undefined)
const next = computed(() => position.value >= 0 ? rows.value[position.value + 1] : undefined)
const paragraphs = (text?: string) => (text ?? '').split(/\n+/).map(line => line.trim()).filter(Boolean)

async function load() {
  loading.value = true
  error.value = ''
  try {
    const [record, list, config, ownStories] = await Promise.all([
      request<Character>('/api/characters/' + props.id),
      request<Row[]>('/api/characters'),
      request<typeof site.value>('/api/site').catch(() => site.value),
      request<Story[]>('/api/characters/' + props.id + '/stories').catch(() => [] as Story[]),
    ])
    detail.value = record
    void recordView('角色', record.name, '/characters/' + encodeURIComponent(record.id))
    rows.value = list
    site.value = config
    stories.value = ownStories
    void loadSupport()
    await nextTick()
    window.setTimeout(() => playArrival(cover.value?.querySelector('.avatar'), record.id), 40)
  } catch (problem) {
    error.value = (problem as Error).message
    detail.value = undefined
    stories.value = []
  } finally {
    loading.value = false
  }
}
/* 把角色分享成一条论坛帖子 */
async function share() {
  if (!detail.value) return
  shareNote.value = ''
  shareLink.value = ''
  try {
    const post = await request<{ id: string }>('/api/forum/share', json('POST', { characterId: detail.value.id, visibility: shareVisibility.value, ...(['only', 'except'].includes(shareVisibility.value) ? { audience: shareAudience.value } : {}) }))
    shareLink.value = '/forum?post=' + post.id
    shareOpen.value = false
    shareNote.value = '已经作为帖子发到论坛了'
  } catch (problem) {
    shareNote.value = (problem as Error).message
  }
}
/* 投果与充能：都消耗松果，投果每天每角色最多 2 颗 */
type Support = { tips: number; tipCount: number; energy: number; today: number; signIn: boolean
  price: { tip: number; tipDailyPerCharacter: number; chargeMin: number; chargeMax: number } }
const support = ref<Support>({ tips: 0, tipCount: 0, energy: 0, today: 0, signIn: false,
  price: { tip: 1, tipDailyPerCharacter: 2, chargeMin: 5, chargeMax: 200 } })
const supportNote = ref('')
const tipBusy = ref(false)

async function loadSupport() {
  try {
    support.value = await request<Support>('/api/characters/' + props.id + '/support')
  } catch { /* 角色不存在时保持默认值 */ }
}

async function tip(event?: MouseEvent) {
  const anchor = event?.currentTarget as HTMLElement | null
  if (!sessionName.value) { supportNote.value = '登录后才能投果'; return }
  if (tipBusy.value) return
  tipBusy.value = true
  supportNote.value = ''
  try {
    const saved = await request<{ tips: number; pinecones: number }>('/api/economy/tip', json('POST', { characterId: props.id }))
    support.value = { ...support.value, tips: support.value.tips + 1, tipCount: support.value.tipCount + 1, today: saved.tips }
    supportNote.value = `投出一颗松果，还剩 ${saved.pinecones} 颗`
    celebrate(anchor, '投出一颗松果')
    await loadEconomy()
  } catch (problem) {
    supportNote.value = (problem as Error).message
  } finally {
    tipBusy.value = false
  }
}


onMounted(load)
watch(() => props.id, id => { if (id) { tab.value = hashTab(); shareLink.value = ''; shareNote.value = ''; load() } })
</script>

<template>
  <p v-if="error" class="feedback ch-error" role="alert"><Icon name="book" /> {{ error }}</p>
  <p v-else-if="loading" class="ch-loading" role="status">正在载入角色档案…</p>
  <article v-else-if="detail" class="ch-page">
    <header class="ch-head">
      <p class="ch-kicker">{{ detail.category || '松界角色' }}</p>
      <h1>{{ detail.name }}</h1>
      <p v-if="detail.tags" class="ch-tagline">{{ detail.tags.split(/[,、，]/).map(item => item.trim()).filter(Boolean).join(' · ') }}</p>
      <p v-if="detail.ownerName" class="ch-owner"><Icon name="user" /> 由 {{ detail.ownerName }} 创作的 OC</p>
      <p v-if="isBirthdayToday" class="ch-birthday"><Icon name="cake" /> 今天是 {{ detail.name }} 的生日</p>
      <div class="ch-actions">
        <button v-if="sessionName" type="button" class="ch-share" @click="shareOpen = !shareOpen"><Icon name="share" /> 分享到论坛</button>
        <a v-else class="ch-share locked" href="/me"><Icon name="lock" /> 登录后可分享到论坛</a>
        <form v-if="shareOpen && sessionName" class="toolbar" @submit.prevent="share">
          <PostAudience v-model:visibility="shareVisibility" v-model:audience="shareAudience" />
          <button type="submit">确认分享</button>
        </form>
        <a v-if="sessionName && detail" class="ch-share" :href="'/messages?shareCharacter=' + encodeURIComponent(detail.id)"><Icon name="chat" /> 私信分享角色</a>
        <a v-if="shareLink" :href="shareLink" class="ch-share-link"><Icon name="chat" /> 去看看这条帖子</a>
        <span v-else-if="shareNote" class="ch-share-note">{{ shareNote }}</span>
      </div>
      <div id="support" class="ch-support" aria-label="投果">
        <button type="button" class="ch-tip" :disabled="tipBusy" @click="tip"
                :title="sessionName ? '投一颗松果给这个角色（每天每个角色最多 2 颗）' : '登录后可以投果'">
          <Icon name="sun" /> 投果
          <strong>{{ support.tips }}</strong>
        </button>
        <span v-if="supportNote" class="ch-support-note" role="status">{{ supportNote }}</span>
        <span v-else-if="support.today" class="ch-support-note">今天已投 {{ support.today }} / {{ support.price.tipDailyPerCharacter }} 颗</span>
      </div>
    </header>

    <nav class="ch-tabs" role="tablist" aria-label="角色档案分区">
      <button v-for="item in tabs" :key="item.key" type="button" role="tab"
              :title="item.hint" :aria-selected="tab === item.key" :aria-pressed="tab === item.key"
              @click="tab = item.key">
        <Icon :name="item.icon" />{{ item.label }}
      </button>
    </nav>

    <Transition name="ch-fade" mode="out-in">
      <section v-if="tab === 'info'" key="info" class="ch-card" role="tabpanel">
        <div class="ch-card-title"><h2>{{ detail.name }}</h2></div>
        <div class="ch-body">
          <div ref="cover" class="ch-cover">
            <Avatar :name="detail.name" :id="detail.id" />
          </div>
          <div class="ch-info">
            <table class="ch-facts">
              <tbody>
                <tr v-for="[label, value] in facts" :key="label">
                  <th scope="row">{{ label }}</th>
                  <td>{{ value }}</td>
                </tr>
              </tbody>
            </table>
            <div class="ch-abstract">
              <p v-if="detail.summary">{{ detail.summary }}</p>
              <p v-else class="ch-muted">还没有填写简介。</p>
            </div>
          </div>
        </div>

        <div class="ch-sections">
          <section class="ch-section">
            <h3>生平</h3>
            <template v-if="paragraphs(detail.biography).length">
              <p v-for="(line, index) in paragraphs(detail.biography)" :key="index" class="ch-prose">{{ line }}</p>
            </template>
            <p v-else class="ch-muted">这个角色的故事还在等作者补完。</p>
          </section>
          <section v-if="stories.length" class="ch-section ch-stories">
            <h3>角色故事 <small>{{ stories.length }}</small></h3>
            <article v-for="story in stories" :key="story.id" :id="'story-' + story.id" class="ch-story">
              <h4>{{ story.title }}</h4>
              <p v-for="(line, index) in paragraphs(story.body)" :key="index" class="ch-prose">{{ line }}</p>
            </article>
          </section>
          <section class="ch-section">
            <h3>外观</h3>
            <template v-if="paragraphs(detail.appearance).length">
              <p v-for="(line, index) in paragraphs(detail.appearance)" :key="index" class="ch-prose">{{ line }}</p>
            </template>
            <p v-else class="ch-muted">暂无外观描述。</p>
          </section>
          <section class="ch-section">
            <h3>性格</h3>
            <template v-if="paragraphs(detail.personality).length">
              <p v-for="(line, index) in paragraphs(detail.personality)" :key="index" class="ch-prose">{{ line }}</p>
            </template>
            <p v-else class="ch-muted">暂无性格描述。</p>
          </section>
          <section v-if="paragraphs(detail.likes).length" class="ch-section">
            <h3>喜好</h3>
            <p v-for="(line, index) in paragraphs(detail.likes)" :key="index" class="ch-prose">{{ line }}</p>
          </section>
        </div>
      </section>

      <section v-else-if="tab === 'gallery'" key="gallery" class="ch-gallery" role="tabpanel">
        <MediaPanel :character-id="detail.id" />
      </section>

      <section v-else key="rights" class="ch-rights" role="tabpanel">
        <div class="ch-card ch-rights-card">
          <h2>互动权限</h2>
          <p class="ch-muted">站点当前开放的互动方式，权限由站点设置统一控制。</p>
          <table class="ch-rights-table">
            <tbody>
              <tr><th scope="row">收藏角色</th><td>{{ site.reactions ? '允许' : '未开放' }}</td></tr>
              <tr><th scope="row">点赞 / 评分</th><td>{{ site.reactions ? '允许' : '未开放' }}</td></tr>
              <tr><th scope="row">留言评论</th><td>{{ site.comments ? '允许（审核后公开）' : '未开放' }}</td></tr>
              <tr><th scope="row">私信互动</th><td>允许（需登录）</td></tr>
              <tr><th scope="row">注册访客账号</th><td>{{ site.registration ? '允许' : '未开放' }}</td></tr>
              <tr><th scope="row">同人创作</th><td>允许，请标注原作者</td></tr>
            </tbody>
          </table>
        </div>
        <div id="comments"><VisitorPanel :character-id="detail.id" /></div>
      </section>
    </Transition>

    <footer class="ch-foot">
      <a class="ch-back" href="/characters"><Icon name="back" /> 返回角色列表</a>
      <div class="ch-switch">
        <a v-if="previous" :href="'/characters/' + previous.id" title="上一位角色">← {{ previous.name }}</a>
        <span v-else class="ch-muted">已是第一位</span>
        <a v-if="next" :href="'/characters/' + next.id" title="下一位角色">{{ next.name }} →</a>
        <span v-else class="ch-muted">已是最后一位</span>
      </div>
    </footer>
  </article>
</template>
