<script setup lang="ts">
// 通过公共空状态说明故障定位结果与已有设备坐标的区别。
import ModulePlaceholder from '../../components/common/ModulePlaceholder.vue'
</script>

<template>
  <ModulePlaceholder
    title="暂无真实故障定位任务"
    description="设备最新 GPS 坐标已经接入故障分布地图；当前后端尚未提供故障区间计算和定位任务结果接口，因此已移除原来的定位进度演示。"
  />
</template>
