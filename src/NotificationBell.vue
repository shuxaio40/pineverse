<script setup lang="ts">
import { onMounted } from 'vue'
import Icon from './Icon.vue'
import { total, watchNotices } from './notify'

onMounted(watchNotices)
</script>

<template>
  <div class="nav-bell">
    <a href="/messages" class="nav-bell-toggle" :aria-label="total ? '消息，' + total + ' 条未读' : '消息'">
      <Icon name="bell" />
      <span>消息</span>
      <i v-if="total" class="nav-bell-dot" aria-hidden="true"></i>
    </a>
  </div>
</template>
