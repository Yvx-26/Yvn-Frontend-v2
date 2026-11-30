<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import type { BoundLineDevice } from '../../../../domain/infrastructure/types'
import { deviceStateLabels } from '../../../../domain/infrastructure/helpers'

const props = defineProps<{
  devices: BoundLineDevice[]
  selectedDeviceId: string
}>()
const emit = defineEmits<{ select: [deviceId: string] }>()

// 明细与地图使用相同的设备编号和节点顺序，切换视图后保留当前节点。
const orderedDevices = computed(() => [...props.devices].sort((a, b) => a.sequence - b.sequence))
</script>

<template>
  <section class="line-monitor-panel line-monitor-node-panel" aria-label="节点明细">
    <header class="line-monitor-panel-header">
      <div><strong>节点明细</strong><span>定位信息与最近上报</span></div>
      <span>{{ devices.length }} 个节点</span>
    </header>
    <div v-if="devices.length" class="line-monitor-node-table-wrap">
      <table class="line-monitor-node-table">
        <thead>
          <tr>
            <th>节点</th>
            <th>设备编号</th>
            <th>位置</th>
            <th>连接状态</th>
            <th>最近上报</th>
            <th>通信延迟</th>
            <th>波形数据</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="device in orderedDevices"
            :key="device.id"
            :class="{ 'is-selected': device.id === selectedDeviceId }"
          >
            <td>
              <button
                type="button"
                :aria-pressed="device.id === selectedDeviceId"
                :aria-label="`选择节点 ${device.sequence}`"
                @click="emit('select', device.id)"
              >
                {{ String(device.sequence).padStart(2, '0') }}
              </button>
            </td>
            <td class="asset-identifier">{{ device.id }}</td>
            <td :title="device.position">{{ device.position || '--' }}</td>
            <td>
              <span class="line-monitor-node-status" :class="`is-${device.state}`">{{
                deviceStateLabels[device.state]
              }}</span>
            </td>
            <td>{{ device.lastSeen || '--' }}</td>
            <td>{{ device.latencyMs == null ? '--' : `${device.latencyMs} ms` }}</td>
            <td>
              <span v-if="device.category === 'locator'">定位节点</span>
              <RouterLink v-else :to="{ name: 'wave-monitor', query: { device: device.id } }"
                >查看波形</RouterLink
              >
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-else class="line-monitor-detail-empty">尚未绑定定位节点，请在线路管理中完成配置。</p>
  </section>
</template>
