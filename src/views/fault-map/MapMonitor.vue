<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { layerVisible, mapLayers } from '@/stores/map-layers'
import { exampleLine } from './map-monitor/example'
import { useInfrastructureStore } from '@/stores/infrastructure'
import CableLineLegend from '@/components/common/CableLineLegend.vue'
import MapLayerSettings from '@/components/map/MapLayerSettings.vue'
import CableMap from './map-monitor/components/CableMap.vue'
import FaultMapDetail from './map-monitor/components/FaultMapDetail.vue'
import LineFilterPanel from './map-monitor/components/LineFilterPanel.vue'
import type { CableLine, MapSelection } from '@/domain/map/types'
import { toCableLines } from '@/domain/map/lines'
import './map-monitor/map-monitor.css'

const infrastructureStore = useInfrastructureStore()
const route = useRoute()
const router = useRouter()
const demo = ref(false)
const settingsOpen = ref(false)
const selectedLineId = ref('')
const focusRevision = ref(0)
const selection = ref<MapSelection>(null)
// 设备坐标来自共享台账；演示故障单独分组，不混入实时定位结果。
const lines = computed(() =>
  demo.value ? [exampleLine] : toCableLines(infrastructureStore.lines, infrastructureStore.devices),
)
const selectedLine = computed(() => lines.value.find((line) => line.id === selectedLineId.value))
const targets = computed<Exclude<MapSelection, null>[]>(() =>
  lines.value
    .filter((line) => !selectedLineId.value || line.id === selectedLineId.value)
    .flatMap((line) => [
      ...(line.fault ? [{ kind: 'fault' as const, line, fault: line.fault }] : []),
      ...line.devices.map((device) => ({ kind: 'device' as const, line, device })),
    ]),
)
const targetKey = (item: MapSelection) =>
  item ? (item.kind === 'fault' ? 'fault:' + item.fault.id : 'device:' + item.device.id) : ''
const selectedKey = computed(() => targetKey(selection.value))
const hiddenTarget = computed(
  () =>
    selection.value &&
    !layerVisible(
      selection.value.kind === 'fault' ? 'faults' : 'devices',
      selection.value.line.status,
    ),
)
const deviceCount = computed(() => lines.value.reduce((sum, line) => sum + line.devices.length, 0))
const faultCount = computed(() => lines.value.filter((line) => line.fault).length)

// 将当前对象写入地址，跨页返回或使用历史链接时仍能找回线路、对象与设置状态。
function syncQuery() {
  const query = { ...route.query }
  for (const key of ['line', 'device', 'fault', 'demo', 'settings']) delete query[key]
  if (selectedLineId.value) query.line = selectedLineId.value
  if (selection.value?.kind === 'device') query.device = selection.value.device.id
  if (selection.value?.kind === 'fault') query.fault = selection.value.fault.id
  if (demo.value) query.demo = '1'
  if (settingsOpen.value) query.settings = 'layers'
  void router.replace({ query, hash: route.hash })
}
function selectLine(line: CableLine) {
  selectedLineId.value = line.id
  selection.value = null
  focusRevision.value++
  syncQuery()
}
function selectMapItem(item: MapSelection) {
  selection.value = item
  if (item) {
    selectedLineId.value = item.line.id
    settingsOpen.value = false
  }
  focusRevision.value++
  syncQuery()
}
function chooseTarget(event: Event) {
  const key = (event.target as HTMLSelectElement).value
  selectMapItem(targets.value.find((item) => targetKey(item) === key) ?? null)
}
function showAll() {
  selectedLineId.value = ''
  selection.value = null
  focusRevision.value++
  syncQuery()
}
function toggleDemo() {
  demo.value = !demo.value
  showAll()
}
function setSettings(open: boolean) {
  settingsOpen.value = open
  syncQuery()
}
function showTarget() {
  const item = selection.value
  if (!item) return
  mapLayers.layerVisibility[item.kind === 'fault' ? 'faults' : 'devices'] = true
  mapLayers.statusVisibility[item.line.status] = true
  focusRevision.value++
}

// 轮询只更新所选对象的坐标和详情，用户显式切换对象时才重新取景。
watch(lines, (next) => {
  const previous = targetKey(selection.value)
  const previousLine = selectedLineId.value
  if (!next.some((line) => line.id === selectedLineId.value)) selectedLineId.value = ''
  const item = selection.value
  if (item) {
    const line = next.find((line) => line.id === item.line.id)
    if (item.kind === 'fault')
      selection.value =
        line?.fault && line.fault.id === item.fault.id
          ? { kind: 'fault', line, fault: line.fault }
          : null
    else {
      const device = line?.devices.find((device) => device.id === item.device.id)
      selection.value = line && device ? { kind: 'device', line, device } : null
    }
  }
  if (previous !== targetKey(selection.value) || previousLine !== selectedLineId.value) syncQuery()
})
watch(
  () => route.query,
  (query) => {
    const previous = selectedLineId.value + '/' + selectedKey.value
    demo.value = query.demo === '1'
    settingsOpen.value = query.settings === 'layers'
    const line = lines.value.find((line) => line.id === query.line)
    selectedLineId.value = line?.id ?? ''
    const candidates = line ? [line] : lines.value
    selection.value = null
    for (const candidate of candidates) {
      if (candidate.fault && candidate.fault.id === query.fault) {
        selection.value = { kind: 'fault', line: candidate, fault: candidate.fault }
        break
      }
      const device = candidate.devices.find((device) => device.id === query.device)
      if (device) {
        selection.value = { kind: 'device', line: candidate, device }
        break
      }
    }
    if (selection.value) selectedLineId.value = selection.value.line.id
    if (previous !== selectedLineId.value + '/' + selectedKey.value) focusRevision.value++
  },
  { immediate: true },
)
</script>

<template>
  <section class="map-monitor-page" aria-label="地图监测">
    <CableMap
      :lines="lines"
      :selected-line-id="selectedLineId"
      :focus-revision="focusRevision"
      :active-fault="selection?.kind === 'fault' ? selection.fault : undefined"
      :active-device-id="selection?.kind === 'device' ? selection.device.id : undefined"
      :settings-open="settingsOpen"
      @show-all="showAll"
      @select-line="selectLine"
      @select-item="selectMapItem"
      @toggle-settings="setSettings(!settingsOpen)"
    />
    <LineFilterPanel
      :lines="lines"
      :selected-line-id="selectedLineId"
      :demo="demo"
      @select="selectLine"
      @toggle-demo="toggleDemo"
    >
      <div class="map-target-selector">
        <p v-if="!lines.length">尚无可用定位对象，请先配置线路与设备坐标。</p>
        <div class="map-target-counts">
          <span
            >定位设备 <b>{{ deviceCount }}</b></span
          ><span
            >故障事件 <b>{{ faultCount }}</b></span
          >
        </div>
        <label
          >定位对象
          <select :value="selectedKey" aria-label="选择定位对象" @change="chooseTarget">
            <option value="">选择设备或故障事件</option>
            <optgroup v-if="targets.some((item) => item.kind === 'fault')" label="故障事件">
              <option
                v-for="item in targets.filter((item) => item.kind === 'fault')"
                :key="targetKey(item)"
                :value="targetKey(item)"
              >
                {{ item.kind === 'fault' ? item.fault.title : '' }} · {{ item.line.name }}
              </option>
            </optgroup>
            <optgroup v-if="targets.some((item) => item.kind === 'device')" label="定位设备">
              <option
                v-for="item in targets.filter((item) => item.kind === 'device')"
                :key="targetKey(item)"
                :value="targetKey(item)"
              >
                {{
                  item.kind === 'device'
                    ? '节点 ' +
                      String(item.device.sequence).padStart(2, '0') +
                      ' · ' +
                      item.device.id
                    : ''
                }}
              </option>
            </optgroup>
          </select>
        </label>
        <p>
          {{
            demo
              ? '演示位置与离线波形关联，仅用于交互查看。'
              : '设备位置随平台上报更新，选择对象可聚焦地图。'
          }}
        </p>
        <p v-if="!faultCount && !demo">当前暂无已定位故障事件。</p>
        <div v-if="hiddenTarget" class="map-target-hidden">
          当前对象所在图层已隐藏。<button type="button" @click="showTarget">显示该对象</button>
        </div>
      </div>
    </LineFilterPanel>
    <div class="map-monitor-live-state">
      <i aria-hidden="true"></i
      ><span>{{
        demo
          ? '离线演示 · 示意坐标'
          : infrastructureStore.backendConnected
            ? '定位数据持续同步'
            : '定位数据连接异常'
      }}</span>
    </div>
    <MapLayerSettings v-if="settingsOpen" @close="setSettings(false)" />
    <Transition name="fault-detail">
      <FaultMapDetail
        v-if="selection && !settingsOpen && !hiddenTarget"
        :selection="selection"
        @close="selectMapItem(null)"
      />
    </Transition>
    <footer class="map-monitor-legend">
      <CableLineLegend />
      <div aria-label="设备与故障点图例">
        <span><i class="is-online"></i>设备在线</span><span><i class="is-warning"></i>设备预警</span
        ><span><i class="is-offline"></i>设备离线</span
        ><span><i class="is-fault"></i>故障定位点</span>
        <span v-if="faultCount"><i class="fault-section-key"></i>告警区段</span>
      </div>
      <span v-if="selectedLine" :title="selectedLine.statusDetail"
        >{{ selectedLine.name }} · {{ selectedLine.statusLabel }}</span
      >
    </footer>
  </section>
</template>
