<script setup lang="ts">
import { ref, watch } from 'vue'
import Icon from './Icon.vue'
const props = defineProps<{ name: string }>()
const failed = ref(false)
watch(() => props.name, () => { failed.value = false })
</script>
<template>
  <span class="visitor-list-avatar" aria-hidden="true">
    <img v-if="!failed" :src="'/api/visitor/user/' + encodeURIComponent(name) + '/avatar'" alt="" loading="lazy" @error="failed = true">
    <Icon v-else name="user" />
  </span>
</template>
