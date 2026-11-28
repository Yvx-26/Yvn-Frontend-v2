<script setup lang="ts">
import { computed, toRefs } from 'vue'
import { useInfrastructureStore } from '../../stores/infrastructure'
import { mapLayers } from '@/stores/map-layers'
import LayerControlPanel from './map-layers/components/LayerControlPanel.vue'
import LayerMap from './map-layers/components/LayerMap.vue'
import LayerSummaryPanel from './map-layers/components/LayerSummaryPanel.vue'
import { layerItems } from './map-layers/data'
import type { MapLayerKey } from '@/domain/map/layers'
import type { CableLineStatus } from '../../domain/map/types'
import { toCableLines } from '../../domain/map/lines'
import './map-layers/map-layers.css'

const infrastructureStore = useInfrastructureStore()
const cableLines = computed(() => toCableLines(infrastructureStore.lines, infrastructureStore.devices))

// 底图、业务覆盖物和线路状态分别控制，组合后的设置传给地图。
const { baseMap, overlayOpacity, layerVisibility, statusVisibility } = toRefs(mapLayers)

// 从开关状态推导已显示图层清单，让控制面板和摘要同步。
const enabledLayerNames = computed(() =>
  layerItems.filter((item) => layerVisibility.value[item.id]).map((item) => item.label),
)

function toggleLayer(key: MapLayerKey) {
  layerVisibility.value[key] = !layerVisibility.value[key]
}

function toggleStatus(status: CableLineStatus) {
  statusVisibility.value[status] = !statusVisibility.value[status]
}
</script>

<template>
  <section class="map-layers-page" aria-label="地图图层">
    <LayerMap
      :base-map="baseMap"
      :layer-visibility="layerVisibility"
      :lines="cableLines"
      :overlay-opacity="overlayOpacity"
      :status-visibility="statusVisibility"
    />

    <div class="map-layers-service-state">
      <i></i>{{ infrastructureStore.backendConnected ? '数据持续同步' : '数据连接异常' }} ·
      图层配置对各模块地图生效
    </div>

    <LayerControlPanel
      :base-map="baseMap"
      :layer-visibility="layerVisibility"
      :status-visibility="statusVisibility"
      @select-base-map="baseMap = $event"
      @toggle-layer="toggleLayer"
      @toggle-status="toggleStatus"
    />

    <LayerSummaryPanel
      :enabled-layer-names="enabledLayerNames"
      :overlay-opacity="overlayOpacity"
      @update-opacity="overlayOpacity = $event"
    />
  </section>
</template>
