<script setup lang="ts">
// 通过公共空状态说明告警数据的接入进度，并引导用户查看现有监测数据。
import ModulePlaceholder from '../../components/common/ModulePlaceholder.vue'
</script>

<template>
  <ModulePlaceholder
    title="暂无真实告警数据"
    description="当前后端尚未建立独立告警表和告警查询接口，因此不再展示前端模拟告警。波形接收与设备在线状态可在综合总览和实时监测中查看。"
  />
</template>
