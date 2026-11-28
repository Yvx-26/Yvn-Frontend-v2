<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { ManagedDevice, ManagedLine } from '../../../../domain/infrastructure/types'
import { baseMapStyle, useBaseLayers, usePreviewLayers } from '@/integrations/amap/layers'
import type { CableLineStatus } from '@/domain/map/types'
import { loadAmap } from '../../../../integrations/amap/loader'
import { cableStroke } from '../../../../integrations/amap/cable-lines'
import type {
  AMapMapInstance,
  AMapNamespace,
  AMapOverlay,
} from '../../../../integrations/amap/types'

const props = defineProps<{
  lineStatus?: CableLineStatus
  device: ManagedDevice
  locationDevice?: ManagedDevice
  line?: ManagedLine
}>()

const bindBase = useBaseLayers()
const layers = usePreviewLayers(() => props.lineStatus)
const mapContainer = ref<HTMLElement>()
const isLoading = ref(true)
const loadError = ref('')
// 纯监测设备可使用关联定位节点的坐标，其余设备使用自身位置。
const locationSource = computed(() => props.locationDevice ?? props.device)
const overlays: AMapOverlay[] = []
let map: AMapMapInstance | undefined
let AMapApi: AMapNamespace | undefined
let initializationId = 0

const mapSignature = computed(() => {
  const source = locationSource.value
  const route = props.line?.devices
    .map((device) => `${device.id}:${device.coordinate.join(',')}`)
    .join('|')
  return `${source.id}:${source.coordinate.join(',')}:${source.state}:${route ?? ''}`
})

function createMarkerContent() {
  const wrapper = document.createElement('div')
  wrapper.className = `device-config-map-marker is-${locationSource.value.state}`
  wrapper.title = `定位设备 ${locationSource.value.id}`
  const point = document.createElement('i')
  wrapper.append(point)
  return wrapper
}

function clearMap() {
  bindBase()
  layers.clear()
  map?.destroy()
  map = undefined
  overlays.splice(0)
}

// 等待 SDK 时记录当前初始化序号，快速切换设备不会显示上一个标记。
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

    map = new AMapApi.Map(mapContainer.value, {
      center: locationSource.value.coordinate,
      zoom: 13,
      mapStyle: baseMapStyle(),
      resizeEnable: true,
      showLabel: true,
      viewMode: '2D',
    })

    const routeDevices = props.line?.devices
      .slice()
      .sort((left, right) => left.sequence - right.sequence)
    if (routeDevices && routeDevices.length >= 2) {
      overlays.push(
        layers.track(new AMapApi.Polyline({
          path: routeDevices.map((device) => device.coordinate),
          ...cableStroke('draft'),
          strokeOpacity: 0.72,
          strokeWeight: 5,
          lineJoin: 'round',
          lineCap: 'round',
          zIndex: 35,
        }), 'lines', 0.72),
      )
    }

    overlays.push(
      layers.track(new AMapApi.Circle({
        center: locationSource.value.coordinate,
        radius: 420,
        strokeColor: '#20d9f5',
        strokeOpacity: 0.45,
        strokeWeight: 1,
        fillColor: '#20d9f5',
        fillOpacity: 0.08,
        zIndex: 38,
      }), 'boundary', 0.45),
      layers.track(new AMapApi.Marker({
        position: locationSource.value.coordinate,
        content: createMarkerContent(),
        anchor: 'center',
        zIndex: 60,
      }), 'devices'),
    )

    map.add(overlays)
    map.setFitView(overlays, false, [42, 44, 42, 44])
    bindBase(map, AMapApi)
    layers.apply()
    isLoading.value = false
  } catch (error) {
    isLoading.value = false
    loadError.value = error instanceof Error ? error.message : '高德地图初始化失败'
  }
}

function focusLocation() {
  map?.setZoomAndCenter(14, locationSource.value.coordinate)
}

// 坐标来源或位置变化时重建标记，关闭面板时使尚未完成的初始化失效。
watch(mapSignature, initializeMap)
onMounted(initializeMap)
onBeforeUnmount(() => {
  initializationId += 1
  clearMap()
})
</script>

<template>
  <div class="device-config-location-map-shell">
    <div ref="mapContainer" class="device-config-location-map"></div>

    <div v-if="isLoading" class="device-config-map-loading">
      <i></i><span>正在加载定位地图</span>
    </div>
    <div v-else-if="loadError" class="device-config-map-error" role="alert">
      <svg><use href="#icon-warning" /></svg>
      <div>
        <strong>地图加载失败</strong><span>{{ loadError }}</span>
      </div>
    </div>

    <div class="device-config-map-top">
      <div class="device-config-map-source">
        <template v-if="line && line.devices.length >= 2">路径预览 · </template>
        定位来源：{{
          device.category === 'monitor' ? locationDevice?.id || '未关联定位设备' : '本机坐标'
        }}
        <span v-if="device.category !== 'monitor'" class="asset-identifier"> · {{ locationSource.id }}</span>
      </div>
      <button type="button" class="device-config-map-focus" @click="focusLocation">
        <svg><use href="#icon-crosshair" /></svg>重新定位
      </button>
    </div>
    <div class="device-config-map-coordinate">
      {{ locationSource.coordinate[0].toFixed(6) }},
      {{ locationSource.coordinate[1].toFixed(6) }}
    </div>
  </div>
</template>
