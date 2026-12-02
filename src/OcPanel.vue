<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import Avatar from './Avatar.vue'
import PostAudience from './PostAudience.vue'
import Icon from './Icon.vue'
import LevelBadge from './LevelBadge.vue'
import { level as myLevel } from './economy'
import { json, request } from './request'
import { refreshSession, sessionName, sessionReady, setSession } from './session'

type Story = { id: string; title: string; body: string; updatedAt: string }
type Oc = {
  otherSchool?: boolean
  id: string; name: string; summary: string; category: string; tags: string
  alias: string; gender: string; age: string; species: string; occupation: string; artist: string
  personality: string; appearance: string; likes: string; birthday: string; height: string; weight: string
  biography: string; publishedAt: string | null; archived: boolean; createdAt: string
  stories: Story[]
}
type Raw = Omit<Oc, 'stories'> & { entries: Story[] }
type Payload = { name: string; limit: number; storyLimit: number; characters: Raw[] }

const blank = (): Oc => ({
  id: '', name: '', summary: '', category: '', tags: '', alias: '', gender: '', age: '', species: '',
  occupation: '', artist: '', personality: '', appearance: '', likes: '', birthday: '', height: '', weight: '',
  biography: '', publishedAt: null, archived: false, createdAt: '', stories: [],
})
const emptyStory = (): Story => ({ id: '', title: '', body: '', updatedAt: '' })

const characters = ref<Oc[]>([])
const limit = ref(6)
const storyLimit = ref(12)
const selected = ref('')
const draft = ref<Oc>(blank())
const story = ref<Story>(emptyStory())
const storyOpen = ref(false)
const busy = ref(false)
const status = ref('')
const error = ref('')
const avatarVersion = ref(Date.now())
const shareLink = ref('')
const shareOpen = ref(false)
const shareVisibility = ref('public')
const shareAudience = ref('')
const shareTitle = ref('')

const selectedCharacter = computed(() => characters.value.find(item => item.id === selected.value))
const canAdd = computed(() => characters.value.length < limit.value)

async function run(task: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  status.value = ''
  error.value = ''
  try { await task() }
  catch (problem) {
    error.value = (problem as Error).message
    if (/登录/.test(error.value)) setSession(null)
  } finally { busy.value = false }
}

async function load() {
  const data = await request<Payload>('/api/oc')
  limit.value = data.limit
  storyLimit.value = data.storyLimit
  characters.value = data.characters.map(row => ({ ...row, stories: row.entries }))
  if (selected.value && !characters.value.some(item => item.id === selected.value)) selected.value = ''
  /* 第一次进来直接选中第一个角色，避免右侧是空白的新建表单 */
  if (!selected.value && characters.value.length) select(characters.value[0].id)
}

function select(id: string) {
  const character = characters.value.find(item => item.id === id)
  if (!character) return
  selected.value = id
  draft.value = { ...character, stories: [] }
  story.value = emptyStory()
  storyOpen.value = false
  shareLink.value = ''
  status.value = ''
  error.value = ''
}

function create() {
  if (!canAdd.value) { error.value = '最多创建 ' + limit.value + ' 个角色，先删掉一个再新建吧'; return }
  selected.value = ''
  draft.value = blank()
  storyOpen.value = false
  shareLink.value = ''
  status.value = '填写资料后点「保存角色」'
  error.value = ''
}

async function save() {
  if (!draft.value.name.trim()) { error.value = '先给这个角色起个名字'; return }
  const editing = Boolean(draft.value.id)
  await run(async () => {
    const payload = {
      otherSchool: Boolean(draft.value.otherSchool),
      name: draft.value.name, summary: draft.value.summary, category: draft.value.category, tags: draft.value.tags,
      alias: draft.value.alias, gender: draft.value.gender, age: draft.value.age, species: draft.value.species,
      occupation: draft.value.occupation, artist: draft.value.artist,
      personality: draft.value.personality, appearance: draft.value.appearance,
      likes: draft.value.likes, birthday: draft.value.birthday, height: draft.value.height,
      weight: draft.value.weight, biography: draft.value.biography,
    }
    const saved = await request<Omit<Oc, 'stories'>>(editing ? '/api/oc/' + draft.value.id : '/api/oc',
      json(editing ? 'PUT' : 'POST', payload))
    /* 新建时先裁好的头像，等有了 id 再传上去 */
    if (pendingBlob.value) {
      await request('/api/oc/' + saved.id + '/avatar', { method:'PUT', headers:{'Content-Type':'image/png'}, body: pendingBlob.value })
      pendingBlob.value = null
      if (pendingPreview.value) { URL.revokeObjectURL(pendingPreview.value); pendingPreview.value = '' }
      avatarVersion.value++
    }
    await load()
    select(saved.id)
    status.value = editing ? '已保存修改' : '角色已创建，往下写第一篇角色故事吧'
  })
}

function remove() {
  const character = selectedCharacter.value
  if (!character) return
  if (!window.confirm('删除角色「' + character.name + '」？它的角色故事、图片、评论与关系会一起删掉，无法撤销。')) return
  run(async () => {
    await request('/api/oc/' + character.id, { method: 'DELETE' })
    selected.value = ''
    draft.value = blank()
    shareLink.value = ''
    await load()
    status.value = '角色已删除'
  })
}

async function uploadAvatar(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
    error.value = '请选择 10 MB 以内的 JPG、PNG 或 WebP 图片'
    return
  }
  /* 新建角色也可以先挑图：裁剪好先存在本地，保存角色后自动上传 */
  cropBitmap.value?.close()
  cropBitmap.value = await createImageBitmap(file)
  cropId.value = draft.value.id
  cropZoom.value = 1
  cropX.value = cropY.value = 50
  cropOpen.value = true
  await nextTick()
  paintAvatarCrop()
}

const cropBitmap = shallowRef<ImageBitmap>()
const cropId = ref('')
const cropOpen = ref(false)
/* 新建角色时还没 id，先把裁好的图存下来，保存成功后再上传 */
const pendingBlob = ref<Blob | null>(null)
const pendingPreview = ref('')
const cropCanvas = ref<HTMLCanvasElement>()
const cropPreview = ref<HTMLCanvasElement>()
const cropZoom = ref(1)
const cropX = ref(50)
const cropY = ref(50)
/* 拖动 / 滚轮直接调整取景，和「我的主页」头像预览一致 */
let dragState: { pointer: number; x: number; y: number; startX: number; startY: number } | undefined
function startCropDrag(event: PointerEvent) {
  const canvas = cropCanvas.value
  if (event.button !== 0 || !canvas) return
  canvas.setPointerCapture(event.pointerId)
  dragState = { pointer: event.pointerId, x: event.clientX, y: event.clientY, startX: cropX.value, startY: cropY.value }
}
function moveCropDrag(event: PointerEvent) {
  const canvas = cropCanvas.value
  if (!dragState || dragState.pointer !== event.pointerId || !canvas) return
  const rect = canvas.getBoundingClientRect()
  cropX.value = Math.max(0, Math.min(100, dragState.startX - (event.clientX - dragState.x) / rect.width * 100))
  cropY.value = Math.max(0, Math.min(100, dragState.startY - (event.clientY - dragState.y) / rect.height * 100))
}
function stopCropDrag() { dragState = undefined }
function wheelCrop(event: WheelEvent) {
  if (!event.deltaY) return
  cropZoom.value = Math.max(1, Math.min(4, Math.round((cropZoom.value - Math.sign(event.deltaY) * .08) * 100) / 100))
}

function paintAvatarCrop() {
  const bitmap = cropBitmap.value
  const canvas = cropCanvas.value
  if (!bitmap || !canvas) return
  const size = Math.min(bitmap.width, bitmap.height) / cropZoom.value
  const sx = (bitmap.width - size) * cropX.value / 100
  const sy = (bitmap.height - size) * cropY.value / 100
  canvas.getContext('2d')?.drawImage(bitmap, sx, sy, size, size, 0, 0, 256, 256)
  /* 裁剪时同步画一张圆形头像预览，看到的就是最终效果 */
  cropPreview.value?.getContext('2d')?.drawImage(bitmap, sx, sy, size, size, 0, 0, 128, 128)
}
function closeAvatarCrop() { cropBitmap.value?.close(); cropBitmap.value = undefined; cropOpen.value = false }
onUnmounted(() => { closeAvatarCrop(); if (pendingPreview.value) URL.revokeObjectURL(pendingPreview.value) })
watch([cropZoom,cropX,cropY], paintAvatarCrop)
function saveAvatarCrop() {
  const canvas = cropCanvas.value
  if (!canvas) return
  if (!draft.value.id) {
    /* 还没保存的角色：先记下裁剪结果，等角色创建后再上传 */
    void (async () => {
      const blob = await new Promise<Blob|null>(resolve => canvas.toBlob(resolve,'image/png'))
      if (!blob) { error.value = '无法裁剪图片'; return }
      if (pendingPreview.value) URL.revokeObjectURL(pendingPreview.value)
      pendingBlob.value = blob
      pendingPreview.value = URL.createObjectURL(blob)
      closeAvatarCrop()
      status.value = '头像已经准备好了，保存角色后自动上传'
    })()
    return
  }
  void run(async () => {
    const blob = await new Promise<Blob|null>(resolve => canvas.toBlob(resolve,'image/png'))
    if (!blob) throw new Error('无法裁剪图片')
    await request('/api/oc/' + draft.value.id + '/avatar', { method:'PUT', headers:{'Content-Type':'image/png'}, body:blob })
    avatarVersion.value++
    closeAvatarCrop()
    status.value = '头像已更新'
  })
}

function share() {
  const character = selectedCharacter.value
  if (!character) return
  run(async () => {
    const post = await request<{ id: string }>('/api/forum/share', json('POST', { characterId: character.id, visibility: shareVisibility.value, ...(['only', 'except'].includes(shareVisibility.value) ? { audience: shareAudience.value } : {}) }))
    shareTitle.value = character.name
    shareLink.value = '/forum?post=' + post.id
    shareOpen.value = false
    status.value = '已经作为帖子发到论坛了'
  })
}

function newStory() {
  story.value = emptyStory()
  storyOpen.value = true
  status.value = ''
}

function editStory(item: Story) {
  story.value = { ...item }
  storyOpen.value = true
  status.value = ''
}

function saveStory() {
  const character = selectedCharacter.value
  if (!character) return
  if (!story.value.title.trim() || !story.value.body.trim()) { error.value = '故事要有标题和正文'; return }
  run(async () => {
    const body = { title: story.value.title, body: story.value.body }
    const url = '/api/oc/' + character.id + '/stories' + (story.value.id ? '/' + story.value.id : '')
    await request(url, json(story.value.id ? 'PUT' : 'POST', body))
    await load()
    storyOpen.value = false
    story.value = emptyStory()
    status.value = '角色故事已保存'
  })
}

function removeStory(item: Story) {
  const character = selectedCharacter.value
  if (!character || !window.confirm('删除故事「' + item.title + '」？')) return
  run(async () => {
    await request('/api/oc/' + character.id + '/stories/' + item.id, { method: 'DELETE' })
    await load()
    if (story.value.id === item.id) { storyOpen.value = false; story.value = emptyStory() }
    status.value = '故事已删除'
  })
}

function time(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })
}

onMounted(async () => {
  if (!sessionReady.value) await refreshSession()
  if (!sessionName.value) return
  await run(load)
})
</script>

<template>
  <p v-if="!sessionReady" class="oc-loading" role="status">正在确认登录状态…</p>

  <section v-else-if="!sessionName" class="panel oc-gate" aria-labelledby="oc-gate-title">
    <span class="oc-gate-icon" aria-hidden="true"><Icon name="lock" /></span>
    <h2 id="oc-gate-title">登录后才能创建自己的 OC</h2>
    <p>注册一个访客账号，就可以上传自己的角色、写角色故事，还能把角色分享到论坛。</p>
    <ul class="oc-gate-list">
      <li><Icon name="user" /> 每个账号最多 {{ limit }} 个角色</li>
      <li><Icon name="book" /> 每个角色最多 {{ storyLimit }} 篇故事</li>
      <li><Icon name="share" /> 一键分享到论坛</li>
    </ul>
    <a class="primary oc-gate-link" href="/me"><Icon name="arrow" /> 去登录 / 注册</a>
  </section>

  <template v-else>
    <div class="oc-bar">
      <p><Icon name="user" /> 以 <strong>{{ sessionName }}<LevelBadge :level="myLevel?.level" /></strong> 的身份创作 · 已用 <strong>{{ characters.length }}</strong> / {{ limit }} 个角色</p>
      <button type="button" class="primary" :disabled="busy || !canAdd" @click="create"><Icon name="plus" /> 新建角色</button>
    </div>
    <p class="oc-privacy"><Icon name="lock" /> 这里的角色只有你自己能看到，不会出现在别人的角色名录里；分享到论坛后，别人只能通过帖子里的链接点开查看。</p>
    <p v-if="status" class="oc-status" role="status"><Icon name="sparkles" /> {{ status }}</p>
    <p v-if="error" class="oc-error" role="alert"><Icon name="lock" /> {{ error }}</p>

    <div class="oc-grid">
      <div v-if="characters.length" class="oc-chips" role="tablist" aria-label="切换角色">
        <button v-for="item in characters" :key="item.id" type="button" class="oc-chip" role="tab"
                :aria-selected="selected === item.id" :aria-pressed="selected === item.id" :title="'编辑 ' + item.name"
                @click="select(item.id)">
          <Avatar :name="item.name" :id="item.id" :revision="avatarVersion" />
          <span>{{ item.name }}</span>
        </button>
      </div>

      <form class="panel editor oc-editor" @submit.prevent="save">
        <fieldset :disabled="busy">
          <legend><Icon :name="draft.id ? 'edit' : 'plus'" /> {{ draft.id ? '编辑角色' : '新建角色' }}</legend>

          <div class="oc-avatar-row">
            <img v-if="pendingPreview" class="oc-avatar-pick" :src="pendingPreview" alt="待上传头像">
            <Avatar v-else-if="draft.id" :name="draft.name" :id="draft.id" :revision="avatarVersion" />
            <span v-else class="oc-avatar-pick empty" aria-hidden="true"><Icon name="user" /></span>
            <div class="oc-avatar-side">
              <label class="oc-upload"><Icon name="image" /> 选择头像并裁剪<input type="file" accept="image/jpeg,image/png,image/webp" @change="uploadAvatar"></label>
              <p class="muted">JPG / PNG / WebP，10 MB 以内。可以拖动和缩放，右侧预览就是最终效果。</p>
            </div>
          </div>

          <label>名字<input v-model.trim="draft.name" maxlength="120" required placeholder="角色的名字"></label>
          <label>一句话简介<textarea v-model="draft.summary" rows="3" maxlength="500" placeholder="他是谁？一句话让人记住他。"></textarea></label>
          <div class="field-grid">
            <label>别名<input v-model.trim="draft.alias" maxlength="120" placeholder="小名、外号"></label>
            <label>性别<input v-model.trim="draft.gender" maxlength="40" placeholder="男 / 女 / 其他"></label>
            <label>年龄<input v-model.trim="draft.age" maxlength="40" placeholder="17 岁"></label>
            <label>生日<input v-model.trim="draft.birthday" maxlength="10" placeholder="08-15（月-日）"></label>
            <label>身高<input v-model.trim="draft.height" maxlength="20" placeholder="170 cm"></label>
            <label>体重<input v-model.trim="draft.weight" maxlength="20" placeholder="55 kg"></label>
            <label>物种<input v-model.trim="draft.species" maxlength="120" placeholder="兽人 / 人类"></label>
            <label>职业<input v-model.trim="draft.occupation" maxlength="120" placeholder="学生 / 咖啡店员"></label>
            <label>原画师<input v-model.trim="draft.artist" maxlength="120" placeholder="这张设定图的绘制者"></label>
          </div>
          <label>外观<textarea v-model="draft.appearance" rows="3" maxlength="4000" placeholder="毛色、眼睛、体型、常穿的装扮…"></textarea></label>
          <label>性格<textarea v-model="draft.personality" rows="3" maxlength="4000" placeholder="说话方式、脾气、习惯…"></textarea></label>
          <label>喜好<input v-model.trim="draft.likes" maxlength="1000" placeholder="爱吃的东西、爱好、在意的人"></label>
          <label>角色档案<textarea v-model="draft.biography" rows="7" maxlength="20000" placeholder="他的过去、现在和想做的事…"></textarea></label>
          <div class="oc-meta">
            <label class="oc-school">
              <input v-model="draft.otherSchool" type="checkbox">
              <span><strong>归入其他学校</strong><small>勾选后会出现在「发现 · 其他学校」里；不勾默认归到「访客创作」。</small></span>
            </label>
            <div class="field-grid oc-meta-fields">
              <label>分类<input v-model.trim="draft.category" maxlength="80" placeholder="留空自动归到「访客创作」"></label>
              <label>标签<input v-model.trim="draft.tags" maxlength="250" placeholder="用顿号分隔"></label>
            </div>
          </div>

          <div class="toolbar oc-actions">
            <button class="primary" :disabled="busy"><Icon name="upload" /> 保存角色</button>
            <a v-if="draft.id" :href="'/messages?shareCharacter=' + encodeURIComponent(draft.id)" class="visitor-list-link"><Icon name="chat" /> 私信分享 OC</a>
            <button v-if="draft.id" type="button" :disabled="busy" @click="shareOpen = !shareOpen"><Icon name="share" /> 分享到论坛</button>
            <a v-if="draft.id" class="oc-view" :href="'/characters/' + draft.id" target="_blank" rel="noopener"><Icon name="arrow" /> 查看公开档案</a>
            <button v-if="draft.id" type="button" class="danger oc-delete" :disabled="busy" @click="remove"><Icon name="trash" /> 删除角色</button>
          </div>
          <div v-if="shareOpen && draft.id" class="toolbar">
            <PostAudience v-model:visibility="shareVisibility" v-model:audience="shareAudience" />
            <button type="button" :disabled="busy || (['only', 'except'].includes(shareVisibility) && shareAudience.length < 2)" @click="share">确认分享</button>
          </div>
          <p v-if="shareLink" class="oc-share" role="status">
            <Icon name="chat" /> 「{{ shareTitle }}」已发到论坛，<a :href="shareLink">去看看这条帖子</a>
          </p>
        </fieldset>
      </form>
    </div>

    <section v-if="selectedCharacter" class="panel oc-story-panel" aria-labelledby="oc-story-title">
      <div class="oc-story-head">
        <div>
          <h2 id="oc-story-title"><Icon name="book" /> 角色故事 · {{ selectedCharacter.name }}</h2>
          <p>这些故事只属于这个角色，会显示在角色档案页里。{{ selectedCharacter.stories.length }} / {{ storyLimit }} 篇</p>
        </div>
        <button type="button" class="primary" :disabled="busy || selectedCharacter.stories.length >= storyLimit" @click="newStory"><Icon name="plus" /> 写新故事</button>
      </div>

      <p v-if="!selectedCharacter.stories.length" class="muted">还没有故事。写一件发生在他身上的小事，角色就活起来了。</p>
      <ul v-else class="oc-story-list">
        <li v-for="item in selectedCharacter.stories" :key="item.id">
          <div class="oc-story-title">
            <strong>{{ item.title }}</strong>
            <small>{{ time(item.updatedAt) }}</small>
          </div>
          <p>{{ item.body.length > 120 ? item.body.slice(0, 120) + '…' : item.body }}</p>
          <div class="toolbar">
            <button type="button" :disabled="busy" @click="editStory(item)"><Icon name="edit" /> 编辑</button>
            <button type="button" class="danger" :disabled="busy" @click="removeStory(item)"><Icon name="trash" /> 删除</button>
          </div>
        </li>
      </ul>

      <form v-if="storyOpen" class="editor oc-story-form" @submit.prevent="saveStory">
        <fieldset :disabled="busy">
          <legend><Icon :name="story.id ? 'edit' : 'plus'" /> {{ story.id ? '编辑故事' : '新的故事' }}</legend>
          <label>标题<input v-model.trim="story.title" maxlength="120" required placeholder="比如：雨天没带伞的那天"></label>
          <label>正文<textarea v-model="story.body" rows="9" maxlength="20000" required placeholder="写一段发生在他身上的故事…"></textarea></label>
          <div class="toolbar">
            <button class="primary" :disabled="busy"><Icon name="upload" /> 保存故事</button>
            <button type="button" :disabled="busy" @click="storyOpen = false; story = emptyStory()"><Icon name="back" /> 取消</button>
          </div>
        </fieldset>
      </form>
    </section>

    <div v-if="cropOpen && cropBitmap" class="lb-mask" @click.self="closeAvatarCrop">
      <div class="lb-dialog oc-crop-dialog" role="dialog" aria-modal="true" aria-label="头像裁剪预览">
        <div class="lb-head">
          <h3><Icon name="user" /> 头像裁剪</h3>
          <button type="button" class="icon-btn" aria-label="关闭" @click="closeAvatarCrop"><Icon name="back" /> 关闭</button>
        </div>
        <div class="oc-crop-stage">
          <div class="oc-crop-work">
            <div class="oc-crop-frame">
              <canvas ref="cropCanvas" width="256" height="256" class="oc-crop-canvas" aria-label="头像裁剪预览"
                      @wheel.prevent="wheelCrop" @pointerdown="startCropDrag" @pointermove="moveCropDrag"
                      @pointerup="stopCropDrag" @pointercancel="stopCropDrag" @lostpointercapture="stopCropDrag"></canvas>
              <span class="oc-crop-guide" aria-hidden="true"></span>
            </div>
            <div class="oc-crop-avatar">
              <canvas ref="cropPreview" width="128" height="128" aria-label="头像圆形预览"></canvas>
              <small>头像效果</small>
            </div>
          </div>
          <div class="oc-crop-tips">
            <strong>拖动取景，滚轮缩放</strong>
            <small>圆圈外的部分会被裁掉，右边就是头像最终的样子。</small>
          </div>
        </div>
        <div class="lb-controls">
          <label>缩放（{{ cropZoom.toFixed(2) }} 倍）<input v-model.number="cropZoom" type="range" min="1" max="4" step=".05"></label>
          <label>左右<input v-model.number="cropX" type="range" min="0" max="100"></label>
          <label>上下<input v-model.number="cropY" type="range" min="0" max="100"></label>
          <div class="toolbar">
            <button type="button" :disabled="busy" @click="closeAvatarCrop">取消</button>
            <button type="button" class="primary" :disabled="busy" @click="saveAvatarCrop"><Icon name="check" /> {{ draft.id ? '应用头像' : '先存下这张' }}</button>
          </div>
        </div>
      </div>
    </div>
  </template>
</template>
