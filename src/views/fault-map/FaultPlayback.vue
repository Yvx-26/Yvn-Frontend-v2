<script setup lang="ts">
// 通过公共空状态说明故障回放所需的事件和处理轨迹数据。
import ModulePlaceholder from '../../components/common/ModulePlaceholder.vue'
</script>

<template>
  <ModulePlaceholder
    title="暂无真实故障回放记录"
    description="当前数据库尚无故障事件及处理轨迹表，页面不再播放前端模拟事件。后续接入真实告警记录后可在此实现时间轴回放。"
  />
</template>
