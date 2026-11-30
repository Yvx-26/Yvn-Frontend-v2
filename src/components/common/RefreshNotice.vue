<script setup lang="ts">
// 轮询失败时保留最近成功的数据，并提供独立重试入口。
defineProps<{ error: string; refreshing: boolean }>()
defineEmits<{ retry: [] }>()
</script>

<template>
  <div v-if="error && !refreshing" class="refresh-notice" role="alert">
    <span>刷新失败：{{ error }}。本次数据未更新。</span>
    <button type="button" @click="$emit('retry')">重新读取</button>
  </div>
</template>

<style scoped>
.refresh-notice {
  display: flex;
  min-width: 0;
  flex: 1 0 100%;
  align-items: center;
  justify-content: space-between;
  padding: 8px 10px;
  color: #f8c36f;
  background: rgba(245, 166, 35, 0.08);
  border: 1px solid rgba(245, 166, 35, 0.25);
  border-radius: 4px;
  font-size: 12px;
  gap: 12px;
}
.refresh-notice span {
  min-width: 0;
  overflow-wrap: anywhere;
}
.refresh-notice button {
  flex: none;
  padding: 4px 8px;
  color: #ffda9d;
  cursor: pointer;
  background: #203044;
  border: 1px solid #8b713d;
  border-radius: 3px;
  font: inherit;
}
</style>
