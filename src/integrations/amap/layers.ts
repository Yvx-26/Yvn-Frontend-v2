import { watch } from 'vue'
import type { BaseMapType } from '@/domain/map/layers'
import { mapLayers, layerVisible } from '@/stores/map-layers'
import type { CableLineStatus } from '@/domain/map/types'
import type { AMapMapInstance, AMapNamespace, AMapOverlay } from './types'

// 地图初次加载时沿用已选底图，切换模块时保持底色一致。
export function baseMapStyle(mode: BaseMapType = mapLayers.baseMap) {
  return mode === 'dark' ? 'amap://styles/darkblue' : 'amap://styles/normal'
}

// 卫星瓦片属于各自的地图实例。切换配置时只替换瓦片，保留相机与业务覆盖物。
export function useBaseLayers(
  base = () => mapLayers.baseMap,
  labels = () => mapLayers.layerVisibility.labels,
) {
  let current: AMapMapInstance | undefined
  let api: AMapNamespace | undefined
  let applied: BaseMapType | undefined
  let satellite: AMapOverlay[] = []
  function apply() {
    if (!current || !api) return
    const mode = base()
    if (applied !== mode) {
      if (satellite.length) current.remove(satellite)
      satellite = []
      current.setMapStyle(baseMapStyle(mode))
      if (mode === 'satellite') {
        satellite = [new api.TileLayer.Satellite(), new api.TileLayer.RoadNet()]
        current.add(satellite)
      }
      applied = mode
    }
    current.setFeatures(labels() ? ['bg', 'road', 'building', 'point'] : ['bg', 'road', 'building'])
    if (satellite[1]) {
      if (labels()) satellite[1].show()
      else satellite[1].hide()
    }
  }
  watch([base, labels], apply)
  return (map?: AMapMapInstance, sdk?: AMapNamespace) => {
    current = map
    api = sdk
    applied = undefined
    satellite = []
    apply()
  }
}

// 单条线路预览共用显隐、状态筛选和透明度，保留定位范围等元素原本的淡化比例。
export function usePreviewLayers(status: () => CableLineStatus | undefined) {
  type Kind = 'lines' | 'devices' | 'boundary'
  const entries = new Map<AMapOverlay, { kind: Kind; strength: number }>()
  function apply() {
    const opacity = mapLayers.overlayOpacity / 100
    for (const [overlay, { kind, strength }] of entries) {
      if (layerVisible(kind, status())) overlay.show()
      else overlay.hide()
      if (kind === 'devices') overlay.setOptions({ opacity })
      else
        overlay.setOptions(
          kind === 'boundary'
            ? { strokeOpacity: strength * opacity, fillOpacity: 0.08 * opacity }
            : { strokeOpacity: strength * opacity },
        )
    }
  }
  watch([mapLayers, status], apply, { deep: true })
  return {
    track<T extends AMapOverlay>(overlay: T, kind: Kind, strength = 1): T {
      entries.set(overlay, { kind, strength })
      return overlay
    },
    apply,
    clear: () => entries.clear(),
  }
}
