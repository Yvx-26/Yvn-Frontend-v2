<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { mapLayers } from '@/stores/map-layers'
import { cableLineStyles } from '@/domain/map/lines'
import type { BaseMapType } from '@/domain/map/layers'
import type { CableLineStatus } from '@/domain/map/types'
import './map-layer-settings.css'

const emit = defineEmits<{ close: [] }>()
const closeButton = ref<HTMLButtonElement>()
const baseMaps: { id: BaseMapType; label: string }[] = [
  { id: 'standard', label: '标准' },
  { id: 'dark', label: '深色' },
  { id: 'satellite', label: '卫星' },
]
const layers = [
  { id: 'lines', label: '电缆线路' },
  { id: 'devices', label: '定位设备' },
  { id: 'faults', label: '故障点' },
  { id: 'warningAreas', label: '告警区域' },
  { id: 'boundary', label: '定位覆盖范围' },
  { id: 'labels', label: '地名标注' },
] as const
const statuses = Object.keys(cableLineStyles) as CableLineStatus[]
let returnFocus: HTMLElement | null = null

// 所有地图直接编辑同一份持久化配置，展开设置不会重建地图或改变相机。
onMounted(() => {
  returnFocus = document.activeElement as HTMLElement | null
  closeButton.value?.focus()
})
onBeforeUnmount(() => {
  if (returnFocus?.isConnected) returnFocus.focus()
})
</script>

<template>
  <aside
    class="map-layer-settings"
    role="dialog"
    aria-label="地图显示设置"
    @keydown.esc.stop.prevent="emit('close')"
  >
    <header>
      <div><strong>地图显示设置</strong><small>公共配置 · 各模块地图同步生效</small></div>
      <button ref="closeButton" type="button" aria-label="关闭地图设置" @click="emit('close')">
        ×
      </button>
    </header>
    <section>
      <h3>底图类型</h3>
      <div class="map-settings-base">
        <button
          v-for="option in baseMaps"
          :key="option.id"
          type="button"
          :aria-pressed="mapLayers.baseMap === option.id"
          @click="mapLayers.baseMap = option.id"
        >
          {{ option.label }}
        </button>
      </div>
    </section>
    <section>
      <h3>业务图层</h3>
      <div class="map-settings-layers">
        <label v-for="layer in layers" :key="layer.id">
          <span>{{ layer.label }}</span
          ><input
            v-model="mapLayers.layerVisibility[layer.id]"
            type="checkbox"
            :aria-label="`显示${layer.label}`"
          />
        </label>
      </div>
    </section>
    <section>
      <h3>线路状态筛选</h3>
      <div class="map-settings-statuses">
        <label v-for="status in statuses" :key="status">
          <input
            v-model="mapLayers.statusVisibility[status]"
            type="checkbox"
            :style="{ accentColor: cableLineStyles[status].color }"
          />{{ cableLineStyles[status].label }}
        </label>
      </div>
    </section>
    <section>
      <label class="map-settings-opacity"
        >业务图层透明度<strong>{{ mapLayers.overlayOpacity }}%</strong></label
      >
      <input
        v-model.number="mapLayers.overlayOpacity"
        type="range"
        min="25"
        max="100"
        aria-label="业务图层透明度"
      />
    </section>
  </aside>
</template>
