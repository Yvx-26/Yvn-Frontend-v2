<script setup lang="ts">
import { RouterLink } from 'vue-router'
import type { MonitoredDevice } from '../types'

// 展示近期上报设备，完整清单与设备详情统一进入设备监测页。
defineProps<{
  devices: MonitoredDevice[]
}>()
</script>

<template>
  <section class="overview-panel overview-device-panel">
    <header class="overview-panel-header">
      <div>
        <strong>设备接入状态</strong>
        <span>监测终端实时连接情况</span>
      </div>
      <RouterLink to="/monitoring/devices">设备监测</RouterLink>
    </header>

    <div class="overview-device-list">
      <article v-for="device in devices" :key="device.id" class="overview-device-item">
        <i :class="`is-${device.status}`" aria-hidden="true"></i>
        <div>
          <strong class="asset-truncate" :title="device.name">{{ device.name }}</strong>
          <span>{{ device.area }}</span>
        </div>
        <small :class="`is-${device.status}`">{{ device.latency }}</small>
      </article>
    </div>
  </section>
</template>
