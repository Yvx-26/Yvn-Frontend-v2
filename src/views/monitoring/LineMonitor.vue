<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { fetchLatestWaveform } from '../../services/telemetry-api'
import { usePolling } from '../../composables/usePolling'
import ModuleState from '../../components/common/ModuleState.vue'
import RefreshNotice from '../../components/common/RefreshNotice.vue'
import { cableLineStyles, resolveCableLineState } from '../../domain/map/lines'
import { useInfrastructureStore } from '../../stores/infrastructure'
import { waveformStatistics } from '../../utils/waveform'
import type { ManagedDevice } from '../../domain/infrastructure/types'
import LineMonitorDevices from './line-monitor/components/LineMonitorDevices.vue'
import LineMonitorList from './line-monitor/components/LineMonitorList.vue'
import LineMonitorMap from './line-monitor/components/LineMonitorMap.vue'
import LineDetailPanel from './line-monitor/components/LineDetailPanel.vue'
import LineEventPanel from './line-monitor/components/LineEventPanel.vue'
import LineNodeTable from './line-monitor/components/LineNodeTable.vue'
import type { LineBatchRuntime, LineEvent, LineMonitorLineView } from './line-monitor/types'
import './line-monitor/line-monitor.css'
import './line-monitor/line-details.css'

const infrastructureStore = useInfrastructureStore()
const route = useRoute()
const router = useRouter()
const batchRuntime = ref<Record<string, LineBatchRuntime>>({})
// 首次进入时优先展示节点最近更新的线路。
const latestLine = computed(
  () =>
    infrastructureStore.lines.slice().sort((left, right) => {
      const latest = (line: (typeof infrastructureStore.lines)[number]) =>
        line.devices
          .map((device) => device.updatedAt || '')
          .sort()
          .pop() ?? ''
      return latest(right).localeCompare(latest(left))
    })[0],
)
// 总览详情和旧页面地址都可以通过 line 参数直接打开指定线路。
const requestedLine = infrastructureStore.lines.find((line) => line.id === route.query.line)
const selectedLineId = ref(requestedLine?.id ?? latestLine.value?.id ?? '')
const selectedDeviceId = ref('')
const activeView = ref<'live' | 'nodes'>('live')
const inspectorView = ref<'devices' | 'events'>('devices')
const isLive = ref(true)
const refreshedAt = ref<Record<string, Date>>({})
const snapshotMessageVisible = ref(false)
let toastTimer: number | undefined

// 用设备档案推导线路状态和在线节点数，批次数据按线路分别缓存。
const lineViews = computed<LineMonitorLineView[]>(() =>
  infrastructureStore.lines.map((line) => {
    return {
      line,
      ...resolveCableLineState(line, infrastructureStore.devices),
      onlineCount: line.devices.filter((device) => device.state === 'online').length,
    }
  }),
)

// 全网线路状态集中放在顶部，线路切换只更新选中项的地图与详情。
const statusCounts = computed(() =>
  Object.entries(cableLineStyles).map(([status, style]) => ({
    status,
    ...style,
    count: lineViews.value.filter((item) => item.status === status).length,
  })),
)

const currentLineView = computed(
  () => lineViews.value.find((item) => item.line.id === selectedLineId.value) ?? lineViews.value[0],
)

// 节点和监测设备合并去重，用同一份线路设备集合生成最新活动与当前异常。
const relatedDevices = computed(() => {
  const line = currentLineView.value?.line
  if (!line) return []
  const byId = new Map<string, ManagedDevice>(line.devices.map((device) => [device.id, device]))
  for (const device of infrastructureStore.devices) {
    if (device.lineId === line.id) byId.set(device.id, device)
  }
  return [...byId.values()]
})
const lastActivity = computed(
  () =>
    relatedDevices.value
      .map((device) => infrastructureStore.lastActivityAt(device.id))
      .filter(Boolean)
      .sort()
      .pop() ?? '',
)
const currentEvents = computed<LineEvent[]>(() =>
  relatedDevices.value
    .filter((device) => device.enabled && device.state !== 'online')
    .map((device) => ({
      id: device.id,
      title: device.state === 'warning' ? '设备数据异常' : '设备当前离线',
      detail: `${device.id} · ${device.lastSeen || '暂无上报'}`,
      time: infrastructureStore.lastActivityAt(device.id)?.split(' ')[1] ?? '--',
      level: 'warning',
    })),
)

const currentRuntime = computed<LineBatchRuntime>(
  () =>
    batchRuntime.value[selectedLineId.value] ?? {
      lineId: selectedLineId.value,
      monitorDeviceId: '--',
      frameId: '尚无监测帧',
      phase: '--',
      pointCount: 0,
      min: 0,
      max: 0,
      peakAbs: 0,
      completeness: 0,
      primaryEvent: '尚未接收到监测数据',
      secondaryEvent: '等待设备接入实时数据链路',
    },
)

const timeText = computed(
  () =>
    refreshedAt.value[selectedLineId.value]?.toLocaleTimeString('zh-CN', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }) ?? '等待读取',
)

function selectLine(lineId: string) {
  selectedLineId.value = lineId
  void router.replace({ query: { ...route.query, line: lineId } })
}

function toggleLive() {
  isLive.value = !isLive.value
}

// 在当前线路的已启用监测设备中优先选最近上报者，用其最新帧计算批次指标。
async function refreshLineData(signal: AbortSignal) {
  await Promise.all(
    infrastructureStore.lines
      .filter((line) => line.id === selectedLineId.value)
      .map(async (line) => {
        const candidates = infrastructureStore.devices.filter(
          (device) => device.lineId === line.id && device.enabled && device.category !== 'locator',
        )
        const monitor =
          infrastructureStore.runtimeDevices
            .map((status) => candidates.find((device) => device.id === status.imei))
            .find(Boolean) ?? candidates[0]
        if (!monitor) {
          delete batchRuntime.value[line.id]
          delete refreshedAt.value[line.id]
          return
        }
        const frame = await fetchLatestWaveform(monitor.id, null, signal)
        signal.throwIfAborted()
        const samples = frame.frame_valid === false ? [] : (frame.waveform_samples ?? [])
        const stats = waveformStatistics(samples)
        batchRuntime.value[line.id] = {
          lineId: line.id,
          monitorDeviceId: monitor.id,
          frameId: frame.frame_id ? `#FRAME-${frame.frame_id}` : '尚无监测帧',
          phase: frame.phase_pair ?? frame.cable ?? '--',
          ...stats,
          frameError:
            frame.frame_valid === false ? `帧校验失败：${frame.frame_error || '协议无效'}` : '',
          primaryEvent:
            frame.frame_valid === false
              ? '最新波形帧未通过协议校验'
              : frame.frame_id
                ? `${frame.created_at ?? '--'} · ${monitor.id} 波形帧入库完成`
                : '尚未接收到监测数据',
          secondaryEvent: `${monitor.id} · ${monitor.lastSeen || '暂无上报'}`,
        }
        refreshedAt.value[line.id] = new Date()
      }),
  )
}

// 把当前线路和监测快照导出为 JSON，下载后释放临时文件地址。
function showSnapshotMessage() {
  const current = currentLineView.value
  if (!current) return
  const snapshot = {
    capturedAt: new Date().toISOString(),
    line: {
      id: current.line.id,
      name: current.line.name,
      state: current.status,
      devices: current.line.devices.map((device) => ({
        id: device.id,
        coordinate: device.coordinate,
        state: device.state,
        lastSeen: device.lastSeen,
      })),
    },
    waveform: currentRuntime.value,
  }
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' }),
  )
  const link = document.createElement('a')
  link.href = url
  link.download = `线路快照-${current.line.id.replace(/[^\w\u4e00-\u9fff-]/g, '_')}-${Date.now()}.json`
  link.click()
  URL.revokeObjectURL(url)
  snapshotMessageVisible.value = true
  if (toastTimer) window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => (snapshotMessageVisible.value = false), 1800)
}

onBeforeUnmount(() => {
  if (toastTimer) window.clearTimeout(toastTimer)
})
// 仅在实时模式下轮询，切换线路后刷新该线路的快照。
const {
  refresh,
  error: refreshError,
  refreshing,
} = usePolling(refreshLineData, 10000, () => isLive.value && Boolean(currentLineView.value))
watch(selectedLineId, () => {
  void refresh(true)
})
watch(
  () => route.query.line,
  (lineId) => {
    selectedLineId.value =
      infrastructureStore.lines.find((line) => line.id === lineId)?.id ??
      latestLine.value?.id ??
      infrastructureStore.lines[0]?.id ??
      ''
  },
)
// 线路切换、节点调整或节点被删除后，修正地图和明细共同使用的选中项。
watch(
  () =>
    `${currentLineView.value?.line.id}:${currentLineView.value?.line.devices.map((device) => device.id).join('|')}`,
  () => {
    const nodes = currentLineView.value?.line.devices ?? []
    if (!nodes.some((device) => device.id === selectedDeviceId.value)) {
      selectedDeviceId.value =
        nodes.find((device) => device.state === 'warning')?.id ?? nodes[0]?.id ?? ''
    }
  },
  { immediate: true },
)
watch(
  () => infrastructureStore.lines.map((line) => line.id).join('|'),
  () => {
    if (!infrastructureStore.lines.some((line) => line.id === selectedLineId.value))
      selectLine(infrastructureStore.lines[0]?.id ?? '')
  },
)
</script>

<template>
  <section class="line-monitor-page" aria-label="线路监测">
    <ModuleState
      v-if="!currentLineView"
      title="暂无线路数据"
      description="请在线路管理中建立线路并绑定定位设备。"
    />
    <template v-else>
      <section class="line-monitor-summary" aria-label="线路监测概况与操作">
        <div class="line-monitor-network-counts" aria-label="全网线路状态">
          <span class="line-monitor-network-label">全网线路</span>
          <span v-for="item in statusCounts" :key="item.status" class="line-monitor-network-count">
            <i class="line-monitor-state-dot" :style="{ background: item.color }"></i>
            {{ item.label }}<strong>{{ item.count }}</strong>
          </span>
        </div>
        <div class="line-monitor-toolbar-actions">
          <span
            >刷新时间<strong>{{ isLive ? timeText : '已暂停' }}</strong></span
          >
          <div class="monitor-panel-actions line-monitor-summary-actions" aria-label="线路监测操作">
            <button type="button" @click="showSnapshotMessage">
              <svg><use href="#icon-history" /></svg>导出快照
            </button>
            <button type="button" :class="{ 'is-live': isLive }" @click="toggleLive">
              <span>{{ isLive ? 'Ⅱ' : '▶' }}</span
              >{{ isLive ? '暂停刷新' : '继续刷新' }}
            </button>
          </div>
        </div>
        <RefreshNotice :error="refreshError" :refreshing="refreshing" @retry="refresh(true)" />
      </section>

      <div class="line-monitor-layout">
        <LineMonitorList
          :lines="lineViews"
          :selected-line-id="selectedLineId"
          @select="selectLine"
        />

        <div class="line-monitor-workspace">
          <div class="line-monitor-view-switch" role="group" aria-label="线路视图">
            <button
              type="button"
              :aria-pressed="activeView === 'live'"
              @click="activeView = 'live'"
            >
              实时监测
            </button>
            <button
              type="button"
              :aria-pressed="activeView === 'nodes'"
              @click="activeView = 'nodes'"
            >
              节点明细
            </button>
          </div>
          <div class="line-monitor-stage">
            <div
              class="line-monitor-center"
              :class="{ 'is-obscured': activeView !== 'live' }"
              :inert="activeView !== 'live' || undefined"
              :aria-hidden="activeView !== 'live'"
            >
              <LineMonitorMap
                :line="currentLineView.line"
                :line-state="currentLineView"
                :selected-device-id="selectedDeviceId"
                :is-live="isLive"
                @select-device="selectedDeviceId = $event"
              />
            </div>
            <LineNodeTable
              v-if="activeView === 'nodes'"
              :devices="currentLineView.line.devices"
              :selected-device-id="selectedDeviceId"
              @select="selectedDeviceId = $event"
            />
          </div>
        </div>

        <aside class="line-monitor-inspector" aria-label="当前线路详情">
          <LineDetailPanel :view="currentLineView" :last-update="lastActivity" />
          <div class="line-monitor-view-switch" role="group" aria-label="线路详情视图">
            <button
              type="button"
              :aria-pressed="inspectorView === 'devices'"
              @click="inspectorView = 'devices'"
            >
              节点状态
            </button>
            <button
              type="button"
              :aria-pressed="inspectorView === 'events'"
              @click="inspectorView = 'events'"
            >
              当前异常 {{ currentEvents.length }}
            </button>
          </div>
          <div class="line-monitor-inspector-body">
            <LineMonitorDevices
              v-if="inspectorView === 'devices'"
              :devices="currentLineView.line.devices"
              :selected-device-id="selectedDeviceId"
              :runtime="currentRuntime"
              @select="selectedDeviceId = $event"
            />
            <LineEventPanel v-else :events="currentEvents" />
          </div>
        </aside>
      </div>
    </template>

    <Transition name="line-monitor-toast">
      <div v-if="snapshotMessageVisible" class="line-monitor-toast" role="status">
        <i></i>当前线路状态快照已导出
      </div>
    </Transition>
  </section>
</template>
