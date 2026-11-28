import { reactive, watch } from 'vue'
import type {
  BaseMapType,
  LayerVisibility,
  MapLayerKey,
  StatusVisibility,
} from '@/domain/map/layers'
import type { CableLineStatus } from '@/domain/map/types'

const storageKey = 'platform.map-layers.v1'
function defaults() {
  return {
    baseMap: 'dark' as BaseMapType,
    overlayOpacity: 85,
    layerVisibility: {
      lines: true,
      devices: true,
      faults: true,
      warningAreas: true,
      boundary: true,
      labels: true,
    } as LayerVisibility,
    statusVisibility: { normal: true, warning: true, draft: true, fault: true } as StatusVisibility,
  }
}

// 只恢复已知选项；新增图层或旧浏览器配置缺项时使用该项的默认值。
function decode(raw: string | null) {
  const settings = defaults()
  const data = JSON.parse(raw || '{}') ?? {}
  if (['standard', 'dark', 'satellite'].includes(data.baseMap)) settings.baseMap = data.baseMap
  if (Number.isFinite(data.overlayOpacity))
    settings.overlayOpacity = Math.min(100, Math.max(25, data.overlayOpacity))
  for (const group of ['layerVisibility', 'statusVisibility'] as const) {
    const flags: Record<string, boolean> = settings[group]
    for (const key of Object.keys(flags))
      if (typeof data[group]?.[key] === 'boolean') flags[key] = data[group][key]
  }
  return settings
}

export const mapLayers = reactive(defaults())
try {
  Object.assign(mapLayers, decode(localStorage.getItem(storageKey)))
} catch {
  /* 浏览器禁用存储时仍共享本次会话的配置。 */
}
watch(mapLayers, () => {
  try {
    localStorage.setItem(storageKey, JSON.stringify(mapLayers))
  } catch {
    /* 继续使用内存配置。 */
  }
})
window.addEventListener('storage', (event) => {
  if (event.key !== storageKey && event.key !== null) return
  try {
    Object.assign(mapLayers, decode(event.newValue))
  } catch {
    /* 忽略不完整的配置。 */
  }
})

export function layerVisible(key: MapLayerKey, status?: CableLineStatus) {
  return mapLayers.layerVisibility[key] && (!status || mapLayers.statusVisibility[status])
}
