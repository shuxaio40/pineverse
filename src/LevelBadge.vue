<script setup lang="ts">
/* 等级徽章：跟用户名字挨着显示，LV1–LV6 各一档颜色 */
const props = defineProps<{ level?: number | null; title?: string; size?: 'sm' | 'md' }>()
</script>

<template>
  <span v-if="props.level && props.level >= 1" class="lv-badge"
        :class="['lv-' + Math.min(props.level, 6), size === 'md' ? 'lv-md' : '']"
        :title="title || '等级 ' + props.level">{{ 'LV' + props.level }}</span>
</template>
