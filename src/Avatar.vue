<script setup lang="ts">
import { computed, ref, watch } from 'vue'
const props = defineProps<{ name: string; id?: string; admin?: boolean; revision?: number }>()
const failed = ref(false)
/* 公开页没有 revision，用启动时间戳兜底，避免上传新头像后刷新仍显示缓存旧图 */
const bootStamp = Date.now()
const url = computed(() => props.id && '/api/' + (props.admin ? 'admin/' : '') +
  'characters/' + encodeURIComponent(props.id) + '/avatar?v=' + (props.revision ?? bootStamp))
watch(url, () => { failed.value = false })
</script>
<template>
  <span class="avatar" aria-hidden="true">
    <img v-if="url && !failed" :key="url" :src="url" alt="" @error="failed = true">
    <template v-else>{{ Array.from(name.trim())[0] || '？' }}</template>
  </span>
</template>
