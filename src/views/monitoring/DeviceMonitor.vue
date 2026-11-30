<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { usePolling } from '../../composables/usePolling'
import ModuleState from '../../components/common/ModuleState.vue'
import RefreshNotice from '../../components/common/RefreshNotice.vue'
import { linkedMonitorText } from '../../domain/infrastructure/helpers'
import { useInfrastructureStore } from '../../stores/infrastructure'
import { fetchLatestWaveform } from '../../services/telemetry-api'
import { createDeviceMonitorRuntimes } from './device-monitor/runtime'
import DeviceDetailPanel from './device-monitor/components/DeviceDetailPanel.vue'
import DeviceMonitorList from './device-monitor/components/DeviceMonitorList.vue'
import './device-monitor/device-monitor.css'

const infrastructureStore = useInfrastructureStore()
const route = useRoute()
const router = useRouter()
const runtimes = ref(createDeviceMonitorRuntimes(infrastructureStore.devices))
// 默认选中最近更新的设备，右侧面板由同一编号查找线路和运行数据。
const latestDevice = computed(
  () =>
    infrastructureStore.devices
      .slice()
      .sort((left, right) => (right.updatedAt || '').localeCompare(left.updatedAt || ''))[0],
)
const requestedDevice = infrastructureStore.devices.find(
  (device) => device.id === route.query.device,
)
const selectedDeviceId = ref(requestedDevice?.id ?? latestDevice.value?.id ?? '')
const isLive = ref(true)

// 在线状态沿用共享档案，在线设备的读帧校验失败在列表和详情中统一标为异常。
const displayDevices = computed(() =>
  infrastructureStore.devices.map((device) => ({
    ...device,
    state:
      device.state !== 'offline' && runtimes.value[device.id]?.frameValid === false
        ? ('warning' as const)
        : device.state,
  })),
)
const deviceCounts = computed(() => [
  { id: 'total', label: '全部设备', value: displayDevices.value.length },
  {
    id: 'online',
    label: '在线',
    value: displayDevices.value.filter((device) => device.state === 'online').length,
  },
  {
    id: 'offline',
    label: '离线',
    value: displayDevices.value.filter((device) => device.state === 'offline').length,
  },
  {
    id: 'warning',
    label: '异常',
    value: displayDevices.value.filter((device) => device.state === 'warning').length,
  },
])

const selectedDevice = computed(
  () =>
    displayDevices.value.find((device) => device.id === selectedDeviceId.value) ??
    displayDevices.value[0],
)

const selectedLine = computed(() =>
  infrastructureStore.lines.find((line) => line.id === selectedDevice.value?.lineId),
)

const currentRuntime = computed(() =>
  selectedDevice.value ? runtimes.value[selectedDevice.value.id] : undefined,
)

const relationText = computed(() => {
  const device = selectedDevice.value
  return device ? linkedMonitorText(device, infrastructureStore.devices) : ''
})

const lastSeenText = computed(() => {
  return selectedDevice.value?.lastSeen || '暂无上报'
})

function selectDevice(deviceId: string) {
  selectedDeviceId.value = deviceId
  void router.replace({ query: { ...route.query, device: deviceId } })
}

function toggleLive() {
  isLive.value = !isLive.value
}

// 只为所选监测设备读取帧状态与事件，定位设备不请求波形数据。
async function refreshDeviceStatus(signal: AbortSignal) {
  const runtime = currentRuntime.value
  const device = selectedDevice.value
  if (!runtime || !device) return
  if (device.category === 'locator') {
    Object.assign(runtime, createDeviceMonitorRuntimes([device])[device.id])
    return
  }
  const frame = await fetchLatestWaveform(device.id, null, signal)
  signal.throwIfAborted()
  const samples = frame.frame_valid === false ? [] : (frame.waveform_samples ?? [])
  runtime.frameId = frame.frame_id ? `#FRAME-${frame.frame_id}` : '--'
  runtime.pointCount = samples.length
  runtime.frameValid = frame.frame_id === null ? null : frame.frame_valid !== false
  runtime.frameError = frame.frame_valid === false ? frame.frame_error || '协议无效' : ''
  runtime.events = frame.frame_id
    ? [
        {
          id: `frame-${frame.frame_id}`,
          level: frame.frame_valid === false ? 'warning' : 'normal',
          title: frame.frame_valid === false ? '波形帧校验失败' : '最新波形帧已入库',
          description: runtime.frameError || `${frame.waveform_points} 个有效采样点`,
          time: frame.created_at ?? '--',
        },
      ]
    : []
}

const {
  refresh,
  error: refreshError,
  refreshing,
} = usePolling(refreshDeviceStatus, 10000, () => isLive.value && Boolean(selectedDevice.value))
// 清单与类别变化时同步运行缓存，改为定位设备后清除原来的波形校验与事件。
watch(
  () => infrastructureStore.devices.map(({ id, category }) => ({ id, category })),
  (devices, previous = []) => {
    const previousCategories = new Map(previous.map((device) => [device.id, device.category]))
    const created = createDeviceMonitorRuntimes(infrastructureStore.devices)
    Object.keys(runtimes.value).forEach((id) => {
      if (!created[id]) delete runtimes.value[id]
    })
    Object.keys(created).forEach((id) => {
      const category = devices.find((device) => device.id === id)?.category
      if (!runtimes.value[id] || previousCategories.get(id) !== category)
        runtimes.value[id] = created[id]!
    })
    if (!infrastructureStore.devices.some((device) => device.id === selectedDeviceId.value))
      selectDevice(infrastructureStore.devices[0]?.id ?? '')
  },
  { immediate: true },
)
watch([() => selectedDevice.value?.id, () => selectedDevice.value?.category], () => {
  void refresh(true)
})
// 兼容总览详情、历史地址和同一路由内的设备参数切换。
watch(
  () => route.query.device,
  (id) => {
    selectedDeviceId.value =
      infrastructureStore.devices.find((device) => device.id === id)?.id ??
      latestDevice.value?.id ??
      ''
  },
)
</script>

<template>
  <section class="device-monitor-page" aria-label="设备监测">
    <ModuleState
      v-if="!selectedDevice || !currentRuntime"
      title="暂无设备数据"
      description="请先在设备配置中添加设备。"
    />
    <template v-else>
      <section class="device-monitor-summary" aria-label="设备监测概况与操作">
        <div class="device-monitor-counts" aria-label="设备状态统计">
          <span v-for="item in deviceCounts" :key="item.id" :class="`is-${item.id}`">
            {{ item.label }}<strong>{{ item.value }}</strong
            ><small>台</small>
          </span>
        </div>
        <div class="device-monitor-toolbar-actions">
          <span class="device-monitor-live-state" :class="{ 'is-paused': !isLive }"
            ><i></i>{{ !isLive ? '已暂停刷新' : refreshError ? '刷新异常' : '实时刷新中' }}</span
          >
          <div class="monitor-panel-actions" aria-label="设备监测操作">
            <button type="button" :class="{ 'is-live': isLive }" @click="toggleLive">
              <span>{{ isLive ? 'Ⅱ' : '▶' }}</span
              >{{ isLive ? '暂停刷新' : '继续刷新' }}
            </button>
          </div>
        </div>
        <RefreshNotice :error="refreshError" :refreshing="refreshing" @retry="refresh(true)" />
      </section>
      <div class="device-monitor-layout">
        <DeviceMonitorList
          :devices="displayDevices"
          :lines="infrastructureStore.lines"
          :selected-device-id="selectedDeviceId"
          @select="selectDevice"
        />

        <DeviceDetailPanel
          :device="selectedDevice"
          :runtime="currentRuntime"
          :line-name="selectedLine?.name ?? '未绑定线路'"
          :relation-text="relationText"
          :last-seen-text="lastSeenText"
        />
      </div>
    </template>
  </section>
</template>
