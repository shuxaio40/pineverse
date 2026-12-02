<script setup lang="ts">
const visibility = defineModel<string>('visibility', { required: true })
const audience = defineModel<string>('audience', { required: true })
</script>
<template>
  <label>谁可以看<select v-model="visibility">
    <option value="public">公开</option><option value="private">仅自己</option>
    <option value="only">仅指定好友</option><option value="except">不给指定好友看</option>
  </select></label>
  <label v-if="visibility === 'only' || visibility === 'except'">好友昵称<input v-model.trim="audience" required maxlength="24"></label>
</template>
