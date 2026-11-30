<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type {
  ManagedDevice,
  ManagedDeviceCategory,
  ManagedDeviceState,
  ManagedLine,
} from '../../../../domain/infrastructure/types'
import type { DeviceMonitorFilter } from '../types'

const props = defineProps<{
  devices: ManagedDevice[]
  lines: ManagedLine[]
  selectedDeviceId: string
}>()

const emit = defineEmits<{
  select: [deviceId: string]
}>()

const activeFilter = ref<DeviceMonitorFilter>('all')
const searchText = ref('')

const categoryLabels: Record<ManagedDeviceCategory, string> = {
  monitor: '监测设备',
  locator: '定位设备',
  integrated: '一体化终端',
}

const stateLabels: Record<ManagedDeviceState, string> = {
  online: '在线',
  warning: '异常',
  offline: '离线',
}

// 结合类别和搜索文字筛选设备，线路名称也参与匹配。
const filteredDevices = computed(() => {
  const keyword = searchText.value.trim().toLowerCase()
  const categoryOrder: Record<ManagedDeviceCategory, number> = {
    monitor: 0,
    locator: 1,
    integrated: 2,
  }

  return props.devices
    .filter((device) => {
      const line = props.lines.find((item) => item.id === device.lineId)
      const matchesCategory = activeFilter.value === 'all' || device.category === activeFilter.value
      const source = `${device.id}${device.name}${device.position}${line?.name ?? ''}`.toLowerCase()
      return matchesCategory && source.includes(keyword)
    })
    .sort(
      (left, right) =>
        categoryOrder[left.category] - categoryOrder[right.category] ||
        left.id.localeCompare(right.id),
    )
})

function lineName(lineId: string) {
  return props.lines.find((line) => line.id === lineId)?.name ?? '未绑定线路'
}

// 筛选隐藏当前设备时，把选择切到结果中的首个设备。
watch(filteredDevices, (devices) => {
  if (devices.length && !devices.some((device) => device.id === props.selectedDeviceId)) {
    emit('select', devices[0]!.id)
  }
})
// 从总览或旧地址切换设备时，让列表同步显示该设备所在的筛选范围。
watch(
  () => props.selectedDeviceId,
  (id) => {
    if (
      props.devices.some((device) => device.id === id) &&
      !filteredDevices.value.some((device) => device.id === id)
    ) {
      activeFilter.value = 'all'
      searchText.value = ''
    }
  },
)
</script>

<template>
  <section class="device-monitor-list-panel" aria-label="设备运行列表">
    <header>
      <div>
        <strong>设备运行列表</strong>
        <span>选择设备查看详情</span>
      </div>
      <em>{{ filteredDevices.length }} 台</em>
    </header>

    <div class="device-monitor-list-tools">
      <div class="device-monitor-filters">
        <button
          v-for="filter in ['all', 'monitor', 'locator', 'integrated'] as const"
          :key="filter"
          type="button"
          :class="{ 'is-active': activeFilter === filter }"
          :aria-pressed="activeFilter === filter"
          @click="activeFilter = filter"
        >
          {{
            filter === 'all'
              ? '全部'
              : filter === 'monitor'
                ? '监测'
                : filter === 'locator'
                  ? '定位'
                  : '一体化'
          }}
        </button>
      </div>

      <label class="device-monitor-search">
        <svg><use href="#icon-wave-search" /></svg>
        <input
          v-model="searchText"
          type="search"
          placeholder="搜索设备编号、名称或线路"
          aria-label="搜索设备"
        />
      </label>
    </div>

    <div class="device-monitor-table-wrap">
      <table v-if="filteredDevices.length" class="device-monitor-table">
        <thead>
          <tr>
            <th>设备</th>
            <th>设备类型</th>
            <th>所属线路</th>
            <th>安装位置</th>
            <th>状态</th>
            <th>最后上报</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="device in filteredDevices"
            :key="device.id"
            :class="{ 'is-selected': device.id === selectedDeviceId }"
            :data-device-id="device.id"
            @click="emit('select', device.id)"
          >
            <td>
              <button
                type="button"
                class="device-monitor-device-name"
                :aria-pressed="device.id === selectedDeviceId"
                @click.stop="emit('select', device.id)"
              >
                <i
                  class="device-monitor-state-dot"
                  :class="`is-${device.state}`"
                  aria-hidden="true"
                ></i>
                <span>
                  <strong class="asset-identifier">{{ device.id }}</strong>
                  <small v-if="device.name !== device.id" :title="device.name">{{
                    device.name
                  }}</small>
                </span>
              </button>
            </td>
            <td>{{ categoryLabels[device.category] }}</td>
            <td :title="lineName(device.lineId)">{{ lineName(device.lineId) }}</td>
            <td :title="device.position">{{ device.position || '--' }}</td>
            <td>
              <span class="device-monitor-list-state" :class="`is-${device.state}`">{{
                stateLabels[device.state]
              }}</span>
            </td>
            <td>{{ device.lastSeen || '暂无上报' }}</td>
          </tr>
        </tbody>
      </table>
      <div v-else class="device-monitor-list-empty" role="status">
        未找到匹配设备，请调整类型或搜索条件。
      </div>
    </div>
  </section>
</template>
