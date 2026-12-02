<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { json, request } from './request'
import Icon from './Icon.vue'
type Image = { id: string; title: string; characterId: string | null; published: boolean }
const props = defineProps<{ admin?: boolean; characterId?: string; characters?: { id: string; name: string }[] }>()
const prefix = props.admin ? '/api/admin/media' : '/api/media'
const rows = ref<Image[]>([])
const title = ref('')
const link = ref('')
const file = ref<File>()
const input = ref<HTMLInputElement>()
const active = ref<Image>()
const status = ref('')
const busy = ref(false)
const shown = computed(() => rows.value.filter(item => props.admin || !props.characterId || props.characterId === item.characterId))
async function run(task: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  status.value = ''
  try { await task() } catch (error) { status.value = (error as Error).message }
  finally { busy.value = false }
}
async function load() { rows.value = await request<Image[]>(prefix) }
onMounted(() => run(load))
function upload() {
  return run(async () => {
    if (!file.value || !title.value.trim()) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.value.type) || file.value.size > 10 * 1024 * 1024) {
      throw new Error('请选择 10 MB 以内的 JPG、PNG 或 WebP 图片')
    }
    const bitmap = await createImageBitmap(file.value)
    const canvas = document.createElement('canvas')
    const ratio = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height))
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio))
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio))
    try {
      const context = canvas.getContext('2d')!
      context.fillStyle = '#fff'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    } finally { bitmap.close() }
    const body = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', .88))
    if (!body) throw new Error('无法转换图片')
    const query = new URLSearchParams({ title: title.value.trim() })
    if (link.value) query.set('characterId', link.value)
    await request(prefix + '?' + query, { method: 'POST', body, headers: { 'Content-Type': 'image/jpeg' } })
    title.value = ''
    file.value = undefined
    if (input.value) input.value.value = ''
    await load()
    status.value = '图片已保存为草稿'
  })
}
function save(item: Image) {
  const { id, ...data } = item
  return run(async () => { await request(prefix + '/' + id, json('PUT', data)); await load(); status.value = '已保存图片设置' })
}
function remove(item: Image) {
  if (!window.confirm('永久删除图片「' + item.title + '」？')) return
  return run(async () => { await request(prefix + '/' + item.id, { method: 'DELETE' }); await load() })
}
</script>
<template>
  <section class="panel world-panel">
    <h2><Icon name="image" /> {{ admin ? '媒体管理' : characterId ? '角色照片' : '作品图片图库' }}</h2>
    <form v-if="admin" class="editor" @submit.prevent="upload">
      <fieldset :disabled="busy">
        <label>图片标题<input v-model.trim="title" maxlength="120" required></label>
        <label>关联角色
          <select v-model="link">
            <option value="">全站作品</option>
            <option v-for="person in characters" :key="person.id" :value="person.id">{{ person.name }}</option>
          </select>
        </label>
        <label>选择图片<input ref="input" type="file" accept="image/jpeg,image/png,image/webp" required @change="file = ($event.target as HTMLInputElement).files?.[0]"></label>
        <button class="primary">上传为草稿</button>
      </fieldset>
    </form>
    <p v-if="status" role="status">{{ status }}</p>
    <p v-if="!shown.length && !busy">暂无图片。</p>
    <ul class="cards media-grid">
      <li v-for="item in shown" :key="item.id" class="panel">
        <button type="button" class="media-preview" :aria-label="'查看大图：' + item.title" @click="active = item">
          <img :src="prefix + '/' + item.id" :alt="item.title" loading="lazy">
        </button>
        <form v-if="admin" class="editor" @submit.prevent="save(item)">
          <fieldset :disabled="busy">
            <label>标题<input v-model.trim="item.title" maxlength="120" required></label>
            <label>角色<select v-model="item.characterId">
              <option :value="null">全站作品</option>
              <option v-for="person in characters" :key="person.id" :value="person.id">{{ person.name }}</option>
            </select></label>
            <label class="check"><input v-model="item.published" type="checkbox">公开图片</label>
            <div class="toolbar"><button>保存</button><button type="button" @click="remove(item)">删除</button></div>
          </fieldset>
        </form>
        <p v-else>{{ item.title }}</p>
      </li>
    </ul>
    <dialog v-if="active" open class="panel media-lightbox" aria-label="图片预览" @keydown.esc="active = undefined">
      <button type="button" autofocus @click="active = undefined">关闭</button>
      <img :src="prefix + '/' + active.id" :alt="active.title">
      <p>{{ active.title }}</p>
    </dialog>
  </section>
</template>
