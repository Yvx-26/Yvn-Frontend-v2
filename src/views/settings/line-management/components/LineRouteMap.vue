<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { BoundLineDevice } from '../../../../domain/infrastructure/types'
import { baseMapStyle, useBaseLayers, usePreviewLayers } from '@/integrations/amap/layers'
import type { CableLineStatus } from '@/domain/map/types'
import { loadAmap } from '../../../../integrations/amap/loader'
import { nodeMarkerContent } from '../../../../integrations/amap/markers'
import { cableStroke } from '../../../../integrations/amap/cable-lines'
import type {
  AMapMapInstance,
  AMapNamespace,
  AMapOverlay,
} from '../../../../integrations/amap/types'

const props = defineProps<{
  lineStatus?: CableLineStatus
  devices: BoundLineDevice[]
  selectedDeviceId: string
}>()

const emit = defineEmits<{
  'select-device': [deviceId: string]
}>()

const bindBase = useBaseLayers()
const layers = usePreviewLayers(() => props.lineStatus)
const mapContainer = ref<HTMLElement>()
const isLoading = ref(true)
const loadError = ref('')
const markerElements = new Map<string, HTMLElement>()
const overlays: AMapOverlay[] = []
let map: AMapMapInstance | undefined
let AMapApi: AMapNamespace | undefined
let initializationId = 0

const selectedDevice = computed(() =>
  props.devices.find((device) => device.id === props.selectedDeviceId),
)

// 节点顺序或坐标变化需重绘路径，仅改变选中节点时只更新标记高亮。
const deviceSignature = computed(() =>
  props.devices
    .map((device) => `${device.id}:${device.sequence}:${device.coordinate.join(',')}`)
    .join('|'),
)

function createDeviceContent(device: BoundLineDevice) {
  const marker = nodeMarkerContent(
    `line-route-device-marker is-${device.state}`,
    device.sequence,
    `第${device.sequence}个定位设备，${device.id}，${device.position}`,
  )
  markerElements.set(device.id, marker)
  return marker
}

function clearMap() {
  bindBase()
  layers.clear()
  map?.destroy()
  map = undefined
  markerElements.clear()
  overlays.splice(0)
}

function syncSelectedDevice() {
  markerElements.forEach((element, deviceId) => {
    element.classList.toggle('is-selected', deviceId === props.selectedDeviceId)
  })
}

// 加载 SDK 后逐个放置节点并连接路径，初始化序号用于丢弃过期任务。
async function initializeMap() {
  const currentInitializationId = ++initializationId
  clearMap()
  isLoading.value = true
  loadError.value = ''
  await nextTick()
  if (!mapContainer.value) return

  try {
    AMapApi ??= await loadAmap(
      import.meta.env.VITE_AMAP_KEY,
      import.meta.env.VITE_AMAP_SECURITY_CODE,
    )
    if (currentInitializationId !== initializationId || !mapContainer.value) return

    const orderedDevices = props.devices
      .slice()
      .sort((left, right) => left.sequence - right.sequence)
    const center = orderedDevices[0]?.coordinate ?? [113.545, 34.818]
    map = new AMapApi.Map(mapContainer.value, {
      center,
      zoom: 12,
      mapStyle: baseMapStyle(),
      resizeEnable: true,
      showLabel: true,
      viewMode: '2D',
    })

    if (orderedDevices.length >= 2) {
      overlays.push(
        layers.track(new AMapApi.Polyline({
          path: orderedDevices.map((device) => device.coordinate),
          ...cableStroke('draft'),
          strokeOpacity: 0.95,
          strokeWeight: 7,
          lineJoin: 'round',
          lineCap: 'round',
          zIndex: 42,
        }), 'lines'),
      )
    }

    orderedDevices.forEach((device) => {
      const content = createDeviceContent(device)
      content.addEventListener('click', (event) => {
        event.stopPropagation()
        emit('select-device', device.id)
      })
      const marker = new AMapApi!.Marker({
        position: device.coordinate,
        content,
        anchor: 'center',
        zIndex: 62,
      })
      overlays.push(layers.track(marker, 'devices'))
    })

    if (overlays.length) {
      map.add(overlays)
      map.setFitView(overlays, false, [70, 90, 70, 90])
    }
    bindBase(map, AMapApi)
    layers.apply()
    isLoading.value = false
    syncSelectedDevice()
  } catch (error) {
    isLoading.value = false
    loadError.value = error instanceof Error ? error.message : '高德地图初始化失败'
  }
}

function focusRoute() {
  if (overlays.length) map?.setFitView(overlays, false, [70, 90, 70, 90])
}

// 草稿变化驱动地图更新，离开页面时销毁覆盖物和底图。
watch(deviceSignature, initializeMap)
watch(() => props.selectedDeviceId, syncSelectedDevice)
onMounted(initializeMap)
onBeforeUnmount(() => {
  initializationId += 1
  clearMap()
})
</script>

<template>
  <section class="line-route-map-shell" aria-label="线路地图路径">
    <div ref="mapContainer" class="line-route-map"></div>

    <div v-if="isLoading" class="line-route-map-loading">
      <span></span><strong>正在加载线路地图</strong>
    </div>
    <div v-else-if="loadError" class="line-route-map-error" role="alert">
      <svg><use href="#icon-warning" /></svg>
      <div>
        <strong>地图加载失败</strong><span>{{ loadError }}</span>
      </div>
    </div>

    <div v-if="devices.length < 2 && !isLoading" class="line-route-map-empty">
      <svg><use href="#icon-map-points" /></svg>
      <strong>尚未生成线路路径</strong>
      <span>绑定至少两个定位设备后自动生成</span>
    </div>

    <div class="line-route-map-tools">
      <button type="button" @click="focusRoute">
        <svg><use href="#icon-crosshair" /></svg>线路全景
      </button>
    </div>

    <div class="line-route-map-coordinate">
      路径预览 ·
      <template v-if="selectedDevice">
        <span class="asset-identifier">{{ selectedDevice.id }}</span> · {{ selectedDevice.coordinate[0].toFixed(4) }},
        {{ selectedDevice.coordinate[1].toFixed(4) }}
      </template>
      <template v-else>请选择定位设备</template>
    </div>
  </section>
</template>
