<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { coverageBoundary, warningArea } from '@/integrations/amap/coverage'
import { baseMapStyle, useBaseLayers } from '@/integrations/amap/layers'
import { mapLayers, layerVisible } from '@/stores/map-layers'
import { loadAmap } from '../../../../integrations/amap/loader'
import { useMapPerspective } from '@/integrations/amap/perspective'
import RouteGlow from './RouteGlow.vue'
import { markerContent, nodeMarkerContent } from '../../../../integrations/amap/markers'
import { cableStroke, createCableLabelLayer } from '../../../../integrations/amap/cable-lines'
import type {
  AMapMapInstance,
  AMapNamespace,
  AMapOverlay,
} from '../../../../integrations/amap/types'
import type {
  CableLine,
  LocatedFault,
  MapSelection,
  PositioningDevice,
} from '../../../../domain/map/types'

const props = defineProps<{
  lines: CableLine[]
  selectedLineId: string
  focusRevision?: number
  activeFault?: LocatedFault
  activeDeviceId?: string
  settingsOpen?: boolean
}>()

const emit = defineEmits<{
  'select-line': [line: CableLine]
  'select-item': [item: MapSelection]
  'show-all': []
  'toggle-settings': []
}>()

const bindBase = useBaseLayers()
const mapContainer = ref<HTMLElement>()
const isLoading = ref(true)
const loadError = ref('')
const { cityView, cityUnavailable, create, switchView } = useMapPerspective()
type RoutePart = { overlay: AMapOverlay; alert: boolean }
const lineOverlays = new Map<string, RoutePart[]>()
let lineLabels: ReturnType<typeof createCableLabelLayer> | undefined
const faultOverlays = new Map<string, AMapOverlay>()
let map: AMapMapInstance | undefined
let mapApi: AMapNamespace | undefined
let disposed = false
const selectedLine = computed(() => props.lines.find((line) => line.id === props.selectedLineId))
const nodes = new Map<
  string,
  { device: PositioningDevice; marker: AMapOverlay; content: HTMLElement; level: number }[]
>()
let boundary: AMapOverlay | undefined
const areas = new Map<string, AMapOverlay>()
const faultElements = new Map<string, HTMLElement>()

// 全网保留两端，放大后依次显示中间节点；故障两侧的设备在局部视图中始终可见。
function syncNodes() {
  const zoom = map?.getZoom() ?? 0
  nodes.forEach((entries, id) => {
    const selected = id === props.selectedLineId
    for (const { marker, device, content, level } of entries) {
      const active = selected && props.activeDeviceId === device.id
      const adjacent = selected && props.activeFault?.between.includes(device.id)
      content.classList.toggle('is-selected', active)
      if (
        layerVisible('devices', props.lines.find((line) => line.id === id)?.status) &&
        (zoom >= level || adjacent || active)
      )
        marker.show()
      else marker.hide()
      content.classList.toggle('show-endpoint', selected)
    }
  })
}

function distributionStroke(line: CableLine, alert = false) {
  const selected = line.id === props.selectedLineId
  const stroke = cableStroke(
    line.fault && line.status === 'fault' ? 'normal' : line.status,
    selected,
  )
  return {
    ...stroke,
    strokeColor: alert ? '#f5aa3c' : stroke.strokeColor,
    strokeWeight: selected ? 4 : 3,
    outlineColor: '#267888',
    borderWeight: 2,
    showDir: false,
  }
}

function createDeviceContent(device: PositioningDevice) {
  return nodeMarkerContent(
    `fault-map-device-marker is-${device.status}`,
    device.sequence,
    `节点 ${device.sequence}，设备 ${device.id}，${device.statusLabel}`,
  )
}

function createFaultContent(fault: LocatedFault) {
  const marker = markerContent('fault-map-fault-marker', fault.title, fault.distanceFromDevice)
  marker.setAttribute('aria-label', `故障点：${fault.title}`)
  return marker
}

// 为一条线路分别创建路径、设备点及可用的故障标记，并关联点击事件。
function createLineOverlays(AMap: AMapNamespace, line: CableLine) {
  const ordered = [...line.devices].sort((a, b) => a.sequence - b.sequence)
  const path = ordered.map((device) => device.coordinate)
  // 按故障两端的节点拆分折线，避免整条线路的描边盖住告警区段。
  const indices = line.fault?.between.map((id) => ordered.findIndex((device) => device.id === id))
  const first = indices ? Math.min(...indices) : -1
  const last = indices ? Math.max(...indices) : -1
  const sections =
    first >= 0 && last > first
      ? [
          { path: path.slice(0, first + 1), alert: false },
          { path: path.slice(first, last + 1), alert: true },
          { path: path.slice(last), alert: false },
        ]
      : [{ path, alert: false }]
  const parts = sections
    .filter((section) => section.path.length >= 2)
    .map((section) => {
      const overlay = new AMap.Polyline({
        path: section.path,
        ...distributionStroke(line, section.alert),
        strokeOpacity: 0.95,
        lineJoin: 'round',
        lineCap: 'round',
      })
      overlay.on('click', () => emit('select-line', line))
      return { overlay, alert: section.alert }
    })
  lineOverlays.set(line.id, parts)

  const area = warningArea(AMap, line)
  if (area) areas.set(line.id, area)
  const entries = ordered.map((device, index) => {
    const content = createDeviceContent(device)
    const endpoint = index === 0 || index === ordered.length - 1
    if (endpoint)
      content.dataset.endpoint = ordered.length === 1 ? '节点' : index === 0 ? '起点' : '终点'
    content.addEventListener('click', (event) => {
      event.stopPropagation()
      emit('select-item', { kind: 'device', line, device })
    })
    const marker = new AMap.Marker({
      position: device.coordinate,
      content,
      anchor: 'center',
      zIndex: 60,
    })
    return { marker, device, content, level: endpoint ? 0 : index % 2 === 0 ? 15 : 17 }
  })
  nodes.set(line.id, entries)
  const devices = entries.map((entry) => entry.marker)

  if (line.fault) {
    const fault = line.fault
    const content = createFaultContent(fault)
    faultElements.set(line.id, content)
    content.addEventListener('click', (event) => {
      event.stopPropagation()
      emit('select-item', { kind: 'fault', line, fault })
    })
    const faultMarker = new AMap.Marker({
      position: line.fault.coordinate,
      content,
      anchor: 'center',
      zIndex: 90,
    })
    faultOverlays.set(line.id, faultMarker)
  }

  return [
    ...parts.map((part) => part.overlay),
    ...devices,
    area,
    faultOverlays.get(line.id),
  ].filter((overlay): overlay is AMapOverlay => Boolean(overlay))
}

function updateLineLabels() {
  const selected = props.lines.find((line) => line.id === props.selectedLineId)
  const ordered = selected
    ? [selected, ...props.lines.filter((line) => line !== selected)]
    : props.lines
  lineLabels?.setRoutes(
    ordered
      .filter((line) => layerVisible('lines', line.status))
      .map((line) => ({
        name: line.name,
        faultPosition: line.fault?.coordinate,
        statusLabel: line.statusLabel,
        path: line.devices
          .slice()
          .sort((a, b) => a.sequence - b.sequence)
          .map((device) => device.coordinate),
      })),
    mapLayers.overlayOpacity / 100,
  )
}

// 高亮样式与相机取景分开，台账刷新时只更新样式，保留用户的缩放和拖动位置。
function syncSelection() {
  updateLineLabels()
  for (const line of props.lines) {
    const alpha = mapLayers.overlayOpacity / 100
    lineOverlays.get(line.id)?.forEach(({ overlay, alert }) => {
      if (layerVisible('lines', line.status)) overlay.show()
      else overlay.hide()
      overlay.setOptions({ ...distributionStroke(line, alert), strokeOpacity: alpha })
    })
    const area = areas.get(line.id)
    if (layerVisible('warningAreas', line.status)) area?.show()
    else area?.hide()
    area?.setOptions({ fillOpacity: 0.1 * alpha, strokeOpacity: 0.8 * alpha })
    const fault = faultOverlays.get(line.id)
    if (layerVisible('faults', line.status)) fault?.show()
    else fault?.hide()
    fault?.setOptions({ opacity: alpha })
    const opacity = alpha * (!props.selectedLineId || line.id === props.selectedLineId ? 1 : 0.45)
    nodes.get(line.id)?.forEach(({ marker }) => marker.setOptions({ opacity }))
  }
  if (layerVisible('boundary')) boundary?.show()
  else boundary?.hide()
  boundary?.setOptions({ strokeOpacity: (0.7 * mapLayers.overlayOpacity) / 100 })
  syncNodes()
}

function focusSelection() {
  if (!map || !mapApi) return
  syncSelection()
  const line = props.lines.find((l) => l.id === props.selectedLineId)
  if (!line) {
    const all = [
      ...[...lineOverlays.values()].flatMap((parts) => parts.map((part) => part.overlay)),
      ...[...nodes.values()].flatMap((entries) => entries.map((n) => n.marker)),
      ...faultOverlays.values(),
    ]
    if (all.length) map.setFitView(all, false, [80, 90, 85, 310])
    return
  }
  const entries = nodes.get(line.id) ?? []
  // 设备定位保留相邻节点作参照，目标节点即使在低缩放级别也保持可见。
  const targetIndex = entries.findIndex((entry) => entry.device.id === props.activeDeviceId)
  if (targetIndex >= 0) {
    const neighbors = entries.slice(Math.max(0, targetIndex - 1), targetIndex + 2)
    map.setFitView(
      neighbors.map((entry) => entry.marker),
      false,
      [90, 350, 90, 310],
    )
    return
  }
  const fault = props.activeFault
  const faultMarker = faultOverlays.get(line.id)
  if (fault && faultMarker) {
    const neighbors = entries
      .filter((n) => fault.between.includes(n.device.id))
      .map((n) => n.marker)
    map.setFitView([faultMarker, ...neighbors], false, [90, 350, 90, 310])
    const icon = faultElements.get(line.id)
    if (icon) {
      icon.classList.remove('is-pulsing')
      void icon.offsetWidth
      icon.classList.add('is-pulsing')
    }
    return
  }
  const route = lineOverlays.get(line.id) ?? []
  const items = [...route.map((part) => part.overlay), ...entries.map((n) => n.marker)]
  if (items.length) map.setFitView(items, false, [80, 90, 85, 310])
}

// SDK 加载完成后创建底图，检查组件是否仍挂载再继续绘制。
async function initializeMap() {
  if (!mapContainer.value) return
  isLoading.value = true
  loadError.value = ''
  lineLabels?.destroy()
  lineLabels = undefined
  bindBase()
  map?.destroy()
  map = undefined
  lineOverlays.clear()
  faultOverlays.clear()

  try {
    const AMap = await loadAmap(
      import.meta.env.VITE_AMAP_KEY,
      import.meta.env.VITE_AMAP_SECURITY_CODE,
    )
    if (disposed || !mapContainer.value) return
    mapApi = AMap
    const options = {
      center: [113.545, 34.818],
      zoom: 12,
      mapStyle: baseMapStyle(),
      // 降低道路底图的视觉权重，线路、故障标记和设备文字保持实色。
      layers: [AMap.createDefaultLayer({ opacity: 0.82 })],
      resizeEnable: true,
      showLabel: true,
      features: ['bg', 'road', 'building', 'point'],
    }
    map = create(AMap, mapContainer.value, options)
    bindBase(map, AMap)
    lineLabels = createCableLabelLayer(map, mapContainer.value)

    map.on('zoomend', syncNodes)
    updateOverlays()
    isLoading.value = false
    focusSelection()
  } catch (error) {
    isLoading.value = false
    loadError.value = error instanceof Error ? error.message : '高德地图初始化失败'
  }
}

// 线路资料更新时替换覆盖物和标签，保留现有地图实例。
function updateOverlays() {
  if (!map || !mapApi) return
  const previous = [
    ...(boundary ? [boundary] : []),
    ...areas.values(),
    ...[...lineOverlays.values()].flatMap((parts) => parts.map((part) => part.overlay)),
    ...[...nodes.values()].flatMap((entries) => entries.map((n) => n.marker)),
    ...faultOverlays.values(),
  ]
  areas.clear()
  nodes.clear()
  faultElements.clear()
  if (previous.length) map.remove(previous)
  lineOverlays.clear()
  faultOverlays.clear()
  const overlays = props.lines.flatMap((line) => createLineOverlays(mapApi!, line))
  boundary = coverageBoundary(
    mapApi,
    props.lines.flatMap((line) => line.devices.map((node) => node.coordinate)),
  )
  if (boundary) overlays.push(boundary)
  if (overlays.length) map.add(overlays)
  syncSelection()
}

watch(
  () => props.lines,
  (lines, old) => {
    updateOverlays()
    if (!old.length && lines.length) focusSelection()
  },
  { deep: true },
)
watch(
  () => [props.selectedLineId, props.focusRevision, props.activeDeviceId],
  () => focusSelection(),
)

watch(mapLayers, syncSelection, { deep: true })
onMounted(initializeMap)
onBeforeUnmount(() => {
  disposed = true
  map?.off('zoomend', syncNodes)
  lineLabels?.destroy()
  lineLabels = undefined
  map?.destroy()
  map = undefined
})
</script>

<template>
  <div class="map-monitor-map-shell">
    <div ref="mapContainer" class="map-monitor-map"></div>
    <RouteGlow
      v-if="
        !isLoading &&
        !loadError &&
        map &&
        selectedLine &&
        layerVisible('lines', selectedLine.status)
      "
      :style="{ opacity: mapLayers.overlayOpacity / 100 }"
      :map="map"
      :line="selectedLine"
    />

    <div v-if="isLoading" class="fault-map-loading">
      <span></span>
      <strong>正在加载高德地图</strong>
    </div>

    <div v-else-if="loadError" class="fault-map-error" role="alert">
      <svg><use href="#icon-warning" /></svg>
      <div>
        <strong>地图加载失败</strong><span>{{ loadError }}</span
        ><button type="button" @click="initializeMap">重试</button>
      </div>
    </div>

    <div class="fault-map-tools" aria-label="地图操作">
      <div
        v-if="!isLoading && !loadError"
        class="fault-map-views"
        role="group"
        aria-label="地图视角"
      >
        <button type="button" :aria-pressed="!cityView" @click="switchView(map, false)">
          平面
        </button>
        <button
          type="button"
          :aria-pressed="cityView"
          :disabled="cityUnavailable"
          :title="cityUnavailable ? '当前地图环境仅支持平面视角' : '倾斜视角查看城市楼块'"
          @click="switchView(map, true)"
        >
          3D 城市
        </button>
      </div>
      <button type="button" aria-label="放大地图" @click="map?.zoomIn()">+</button>
      <button type="button" aria-label="缩小地图" @click="map?.zoomOut()">−</button>
      <button type="button" aria-label="查看线路全景" @click="emit('show-all')">
        <svg><use href="#icon-crosshair" /></svg>
      </button>
      <button
        type="button"
        aria-label="聚焦当前线路"
        :disabled="!selectedLineId"
        @click="focusSelection()"
      >
        <svg><use href="#icon-route" /></svg>
      </button>
      <button
        type="button"
        aria-label="地图设置"
        :aria-expanded="settingsOpen ?? false"
        @click="emit('toggle-settings')"
      >
        <svg><use href="#icon-layers" /></svg>
      </button>
    </div>
  </div>
</template>
