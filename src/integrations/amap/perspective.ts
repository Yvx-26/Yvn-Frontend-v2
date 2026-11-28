import { ref } from 'vue'
import type { AMapMapInstance, AMapNamespace } from './types'

// 使用同一实例切换视角，保留中心和缩放；不支持楼块的环境继续使用平面地图。
export function useMapPerspective() {
  const cityView = ref(false)
  const cityUnavailable = ref(false)
  function create(sdk: AMapNamespace, container: HTMLElement, options: Record<string, unknown>) {
    cityView.value = false
    cityUnavailable.value = false
    const camera = { ...options, pitch: 0, rotateEnable: false, pitchEnable: false }
    try {
      return new sdk.Map(container, {
        ...camera,
        viewMode: '3D',
        showBuildingBlock: true,
        roofColor: '#243b50',
        wallColor: '#142637',
      })
    } catch {
      cityUnavailable.value = true
      return new sdk.Map(container, { ...camera, viewMode: '2D' })
    }
  }
  function switchView(map: AMapMapInstance | undefined, enabled: boolean) {
    if (!map || cityUnavailable.value || enabled === cityView.value) return
    map.setStatus({ pitchEnable: true, rotateEnable: true })
    map.setPitch(enabled ? 35 : 0, true)
    if (!enabled) map.setRotation(0, true)
    cityView.value = enabled && map.getPitch() > 0
    if (enabled && !cityView.value) cityUnavailable.value = true
    map.setStatus({ pitchEnable: cityView.value, rotateEnable: cityView.value })
  }
  return { cityView, cityUnavailable, create, switchView }
}
