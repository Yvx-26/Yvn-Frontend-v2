<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { layerVisible } from '@/stores/map-layers'
import { exampleLine } from './fault-distribution/example'
import { useInfrastructureStore } from '../../stores/infrastructure'
import CableLineLegend from '../../components/common/CableLineLegend.vue'
import CableMap from './fault-distribution/components/CableMap.vue'
import FaultMapDetail from './fault-distribution/components/FaultMapDetail.vue'
import LineFilterPanel from './fault-distribution/components/LineFilterPanel.vue'
import type { CableLine, MapSelection } from '../../domain/map/types'
import { toCableLines } from '../../domain/map/lines'
import './fault-distribution/fault-distribution.css'

const infrastructureStore = useInfrastructureStore()
// 将线路台账转换为可绘制的路径，供地图和筛选列表共用。
const demo = ref(false)
const lines = computed(() =>
  demo.value ? [exampleLine] : toCableLines(infrastructureStore.lines, infrastructureStore.devices),
)
const selectedLineId = ref('')
const focusRevision = ref(0)
const selection = ref<MapSelection>(null)

const selectedLine = computed(() => lines.value.find((line) => line.id === selectedLineId.value))

// 线路清单刷新后校准选中项，使弹出的详情仍对应有效线路。
watch(lines, (nextLines) => {
  if (!nextLines.some((line) => line.id === selectedLineId.value)) selectedLineId.value = ''
  const current = selection.value
  if (current) {
    const line = nextLines.find((line) => line.id === current.line.id)
    if (current.kind === 'fault') {
      selection.value =
        line?.fault && line.fault.id === current.fault.id
          ? { kind: 'fault', line, fault: line.fault }
          : null
      return
    }
    const device = line?.devices.find((device) => device.id === current.device.id)
    selection.value = line && device ? { kind: 'device', line, device } : null
  }
})

// 切换线路或点击地图对象时同步选中状态，由详情面板承接定位入口。
function selectLine(line: CableLine) {
  selectedLineId.value = line.id
  selection.value = null
  focusRevision.value++
}

function selectMapItem(item: MapSelection) {
  selection.value = item
  if (item) selectedLineId.value = item.line.id
  if (item?.kind === 'fault') focusRevision.value++
}

function showAll() {
  selectedLineId.value = ''
  selection.value = null
  focusRevision.value++
}
function toggleDemo() {
  demo.value = !demo.value
  showAll()
}
</script>

<template>
  <section class="fault-distribution-page" aria-label="故障分布地图">
    <CableMap
      :lines="lines"
      :selected-line-id="selectedLineId"
      :focus-revision="focusRevision"
      :active-fault="selection?.kind === 'fault' ? selection.fault : undefined"
      @show-all="showAll"
      @select-line="selectLine"
      @select-item="selectMapItem"
    />

    <div class="fault-distribution-live-state">
      <i aria-hidden="true"></i>
      <span>{{
        demo
          ? '离线演示 · 示意坐标'
          : infrastructureStore.backendConnected
            ? '地图数据持续同步'
            : '地图数据连接异常'
      }}</span>
    </div>

    <LineFilterPanel
      :lines="lines"
      :selected-line-id="selectedLineId"
      :demo="demo"
      @select="selectLine"
      @toggle-demo="toggleDemo"
    />

    <Transition name="fault-detail">
      <FaultMapDetail v-if="selection && layerVisible(selection.kind === 'fault' ? 'faults' : 'devices', selection.line.status)" :selection="selection" @close="selection = null" />
    </Transition>

    <footer class="fault-distribution-legend">
      <CableLineLegend />
      <div aria-label="设备与故障点图例">
        <span><i class="is-online"></i>设备在线</span>
        <span><i class="is-warning"></i>设备预警</span>
        <span><i class="is-offline"></i>设备离线</span>
        <span><i class="is-fault"></i>故障定位点</span>
        <span v-if="lines.some((line) => line.fault)"
          ><i class="fault-section-key"></i>告警区段</span
        >
      </div>
      <span v-if="selectedLine" :title="selectedLine.statusDetail"
        >{{ selectedLine.name }} · {{ selectedLine.statusDetail }}</span
      >
    </footer>
  </section>
</template>
