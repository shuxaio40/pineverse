<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { json, request } from './request'
import Icon from './Icon.vue'

type Payload = { captchaId: string; captcha: number[] }
const emit = defineEmits<{ (e: 'update', value: Payload): void }>()
const id = ref('')
const svg = ref('')
const selected = ref<number[]>([])
const status = ref('')
const busy = ref(false)

async function refresh() {
  if (busy.value) return
  busy.value = true
  try {
    const result = await request<{ id: string; svg: string }>('/api/visitor/captcha', json('POST', {}))
    id.value = result.id
    svg.value = result.svg
    selected.value = []
    status.value = ''
  } catch (error) { status.value = (error as Error).message }
  finally { busy.value = false }
}
function toggle(index: number) {
  const at = selected.value.indexOf(index)
  if (at >= 0) selected.value.splice(at, 1)
  else selected.value.push(index)
}
watch([id, selected], () => {
  emit('update', { captchaId: id.value, captcha: [...selected.value].sort((a, b) => a - b) })
}, { deep: true })
onMounted(refresh)
defineExpose({ refresh })
</script>
<template>
  <div class="login-captcha">
    <div class="captcha-stage">
      <div class="captcha-art" v-html="svg"></div>
      <div class="captcha-hits">
        <button v-for="n in 9" :key="n" type="button" :class="{ on: selected.includes(n - 1) }"
                :aria-label="'选择第 ' + n + ' 格'" @click="toggle(n - 1)"></button>
      </div>
    </div>
    <div class="captcha-info">
      <p><Icon name="shield" /> 点出图中所有松果</p>
      <button type="button" :disabled="busy" @click="refresh"><Icon name="history" /> 换一张</button>
      <small>已选 {{ selected.length }} 格 · 5 分钟内有效</small>
      <small v-if="status" role="status">{{ status }}</small>
    </div>
  </div>
</template>
