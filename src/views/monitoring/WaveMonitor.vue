<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useInfrastructureStore } from '../../stores/infrastructure'
import {
  fetchLatestWaveform,
  fetchWaveHistory,
  fetchHistoryWaveform,
  type WaveHistoryFrame,
} from '../../services/telemetry-api'
import { isRequestCancelled } from '../../services/http'
import WaveHistoryStrip from './wave-monitor/components/WaveHistoryStrip.vue'
import { usePolling } from '../../composables/usePolling'
import { linkedMonitorText } from '../../domain/infrastructure/helpers'
import ModuleState from '../../components/common/ModuleState.vue'
import { createWaveMonitorRuntimes } from './wave-monitor/runtime'
import WaveDetailPanel from './wave-monitor/components/WaveDetailPanel.vue'
import WaveformPanel from './wave-monitor/components/WaveformPanel.vue'
import WaveSourceList from './wave-monitor/components/WaveSourceList.vue'
import './wave-monitor/wave-monitor.css'

const infrastructureStore = useInfrastructureStore()
const route = useRoute()
const runtimes = ref(createWaveMonitorRuntimes(infrastructureStore.devices))
const selectedDeviceId = ref('')
const selectedPhasePair = ref<string | null>(null)
const isLive = ref(true)
const historyStrip = ref<InstanceType<typeof WaveHistoryStrip>>()
const historyOpen = ref(false)
const historyFrameId = ref<number | null>(null)
const historyFrames = ref<WaveHistoryFrame[]>([])
const historyBeforeId = ref<number | null>(null)
const historyHasMore = ref(false)
const historyLoading = ref(false)
const historyError = ref('')
let historyController: AbortController | undefined
let historyRevision = 0

// 切换设备或相间时废弃旧分页请求，防止上一组历史记录混入新列表。
function resetHistory() {
  historyRevision += 1
  historyController?.abort()
  historyFrames.value = []
  historyBeforeId.value = null
  historyHasMore.value = true
  historyLoading.value = false
  historyError.value = ''
}
// 用末帧编号继续取更早的记录，只有当前版本的结果可以更新游标。
async function loadMoreHistory() {
  const device = selectedDeviceId.value,
    phase = selectedPhasePair.value
  if (!device || !phase || historyLoading.value || !historyHasMore.value) return
  const revision = historyRevision
  const controller = new AbortController()
  historyController = controller
  historyLoading.value = true
  historyError.value = ''
  try {
    const page = await fetchWaveHistory(device, phase, historyBeforeId.value, controller.signal)
    if (controller.signal.aborted || revision !== historyRevision) return
    const ids = new Set(historyFrames.value.map((frame) => frame.ID))
    historyFrames.value.push(...page.data.filter((frame) => !ids.has(frame.ID)))
    historyBeforeId.value = page.next_before_id
    historyHasMore.value = page.data.length > 0 && page.next_before_id !== null
  } catch (cause) {
    if (revision === historyRevision && !isRequestCancelled(cause))
      historyError.value = cause instanceof Error ? cause.message : '历史列表读取失败'
  } finally {
    if (revision === historyRevision) historyLoading.value = false
  }
}
onBeforeUnmount(() => {
  historyController?.abort()
})
const monitorDevices = computed(() =>
  infrastructureStore.devices.filter((device) => device.enabled && device.category !== 'locator'),
)
const selectedDevice = computed(() =>
  monitorDevices.value.find((device) => device.id === selectedDeviceId.value),
)
const selectedLine = computed(() =>
  infrastructureStore.lines.find((line) => line.id === selectedDevice.value?.lineId),
)
const currentRuntime = computed(() => runtimes.value[selectedDeviceId.value])
const relationText = computed(() =>
  selectedDevice.value ? linkedMonitorText(selectedDevice.value, infrastructureStore.devices) : '',
)
const { refresh, error: waveformError } = usePolling(
  refreshWaveform,
  5000,
  () => isLive.value && Boolean(selectedDevice.value),
)

// 按可监测清单维护帧缓存；原设备失效时退出其回放，按新设备重新读取波形。
watch(
  () => monitorDevices.value.map((device) => device.id).join('|'),
  () => {
    const created = createWaveMonitorRuntimes(monitorDevices.value)
    Object.keys(runtimes.value).forEach((id) => {
      if (!created[id]) delete runtimes.value[id]
    })
    Object.keys(created).forEach((id) => {
      if (!runtimes.value[id]) runtimes.value[id] = created[id]!
    })
    if (!monitorDevices.value.some((device) => device.id === selectedDeviceId.value)) {
      const requested = typeof route.query.device === 'string' ? route.query.device : ''
      const nextId =
        monitorDevices.value.find((device) => device.id === requested)?.id ??
        monitorDevices.value[0]?.id ??
        ''
      if (selectedDeviceId.value) selectDevice(nextId)
      else selectedDeviceId.value = nextId
    }
  },
  { immediate: true },
)
watch(
  () => route.query.device,
  (id) => {
    if (typeof id === 'string' && monitorDevices.value.some((device) => device.id === id))
      selectDevice(id)
  },
)

watch([selectedDeviceId, selectedPhasePair], () => {
  resetHistory()
  if (selectedPhasePair.value) void loadMoreHistory()
})

// 回放前暂停实时轮询，等待停用监听生效后再请求指定帧。
async function selectHistoryFrame(frame: WaveHistoryFrame) {
  if (frame.CABLE !== selectedPhasePair.value || frame.IMEI !== selectedDeviceId.value) return
  isLive.value = false
  historyFrameId.value = frame.ID
  await nextTick()
  void refresh(true)
}
function toggleLive() {
  if (isLive.value) {
    isLive.value = false
    return
  }
  historyFrameId.value = null
  isLive.value = true
  resetHistory()
  if (selectedPhasePair.value) void loadMoreHistory()
}

function selectDevice(deviceId: string) {
  historyOpen.value = false
  historyFrameId.value = null
  selectedDeviceId.value = deviceId
  selectedPhasePair.value = null
  void refresh(true)
}
// 相间切换时先清空旧采样和故障结果，避免加载期间混用两帧数据。
function selectPhasePair(phasePair: string) {
  if (phasePair === selectedPhasePair.value) {
    historyOpen.value = !historyOpen.value
    return
  }
  historyOpen.value = true
  historyFrameId.value = null
  selectedPhasePair.value = phasePair
  const runtime = currentRuntime.value
  if (runtime) {
    runtime.waveformSamples = []
    runtime.phase = phasePair
    runtime.frameId = null
    runtime.frameValid = null
    runtime.frameError = '正在读取当前相间波形'
    runtime.batchId = '正在读取'
    runtime.receiveTime = '--'
    runtime.faultType = null
    runtime.faultDistanceM = null
    runtime.interphaseResults = {}
  }
  void refresh(true)
}
async function browseHistory(delta: number) {
  if (!selectedPhasePair.value) return
  historyOpen.value = true
  await nextTick()
  historyStrip.value?.scrollHistory(delta)
}
// 根据实时或回放模式选择查询接口，返回时再核对设备、相间和帧号。
async function refreshWaveform(signal: AbortSignal) {
  const runtime = currentRuntime.value
  const deviceId = selectedDeviceId.value
  const phase = selectedPhasePair.value
  if (!runtime || !deviceId) return
  const requestedFrameId = historyFrameId.value
  const frame =
    requestedFrameId === null
      ? await fetchLatestWaveform(deviceId, phase, signal, true)
      : await fetchHistoryWaveform(deviceId, requestedFrameId, signal)
  signal.throwIfAborted()
  if (
    deviceId !== selectedDeviceId.value ||
    phase !== selectedPhasePair.value ||
    requestedFrameId !== historyFrameId.value
  )
    return
  if (requestedFrameId !== null && frame.frame_id !== requestedFrameId)
    throw new Error('该历史帧已不存在，请重新选择')
  if (requestedFrameId !== null && frame.frame_valid !== false && frame.phase_pair !== phase)
    throw new Error('历史帧的相间与当前选择不符')
  // 先更新各相间的新状态，再按帧号去重，当前波形不变时仍可反映其他相间变化。
  if (requestedFrameId === null) runtime.phaseStates = frame.phase_states ?? {}
  if (frame.frame_id === runtime.frameId && frame.frame_id !== null) return
  runtime.frameId = frame.frame_id
  runtime.frameValid = frame.frame_id === null ? null : frame.frame_valid !== false
  runtime.frameError =
    frame.frame_id === null
      ? `${phase ?? '当前设备'}暂无可用波形帧`
      : frame.frame_valid === false
        ? `帧校验失败：${frame.frame_error || '协议无效'}`
        : ''
  runtime.phase = frame.phase_pair ?? phase ?? frame.cable ?? null
  runtime.waveformSamples = runtime.frameValid ? (frame.waveform_samples ?? []) : []
  runtime.faultType = runtime.frameValid ? (frame.fault_type ?? null) : null
  runtime.faultDistanceM = runtime.frameValid ? (frame.fault_distance_m ?? null) : null
  runtime.interphaseResults = runtime.frameValid ? (frame.interphase_results ?? {}) : {}
  runtime.batchId = frame.frame_id === null ? '暂无波形' : `#FRAME-${frame.frame_id}`
  runtime.receiveTime = frame.created_at?.split(' ')[1] ?? frame.created_at ?? '--'
  if (frame.frame_id !== null && requestedFrameId === null) {
    runtime.events.unshift({
      id: `${deviceId}-${frame.frame_id}`,
      level: runtime.frameValid ? 'normal' : 'warning',
      title: runtime.frameValid ? '真实波形帧已接收' : '波形帧校验失败',
      description: runtime.frameValid
        ? `${runtime.phase ?? '--'} 相间 · ${runtime.waveformSamples.length} 个有效采样点`
        : runtime.frameError,
      time: frame.created_at ?? '--',
    })
    runtime.events = runtime.events.slice(0, 4)
  }
}
</script>

<template>
  <section class="wave-monitor-page" aria-label="行波监测">
    <ModuleState
      v-if="!selectedDevice || !currentRuntime"
      title="暂无可监测的数据源"
      description="请在设备配置中添加并启用监测设备或一体化终端。"
    />
    <div v-else class="wave-monitor-layout">
      <WaveSourceList
        :devices="infrastructureStore.devices"
        :lines="infrastructureStore.lines"
        :selected-device-id="selectedDeviceId"
        @select="selectDevice"
      />
      <WaveformPanel
        :runtime="currentRuntime"
        :is-live="isLive"
        :selected-phase-pair="selectedPhasePair"
        @select-phase="selectPhasePair"
        @scroll-history="browseHistory"
      >
        <template #history>
          <WaveHistoryStrip
            v-if="selectedPhasePair && historyOpen"
            ref="historyStrip"
            :key="`${selectedDeviceId}-${selectedPhasePair}`"
            :phase="selectedPhasePair"
            :frames="historyFrames"
            :current-frame-id="currentRuntime.frameId"
            :loading="historyLoading"
            :has-more="historyHasMore"
            :error="historyError"
            :read-error="waveformError"
            @select="selectHistoryFrame"
            @more="loadMoreHistory"
          />
        </template>
        <template #actions>
          <div class="monitor-panel-actions" aria-label="行波监测操作">
            <button type="button" :class="{ 'is-live': isLive }" @click="toggleLive">
              <span>{{ isLive ? 'Ⅱ' : '▶' }}</span
              >{{ isLive ? '暂停刷新' : historyFrameId !== null ? '返回实时' : '继续刷新' }}
            </button>
          </div>
        </template>
      </WaveformPanel>
      <WaveDetailPanel
        :runtime="currentRuntime"
        :device="selectedDevice"
        :line-name="selectedLine?.name ?? '未绑定线路'"
        :relation-text="relationText"
      />
    </div>
  </section>
</template>
