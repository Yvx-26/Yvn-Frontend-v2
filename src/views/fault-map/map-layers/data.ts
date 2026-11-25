import type { BaseMapOption, LayerItem } from './types'

// 底图选项与业务覆盖物的名称、图标集中供图层控制面板使用。
export const baseMapOptions: BaseMapOption[] = [
  { id: 'standard', label: '标准' },
  { id: 'dark', label: '深色' },
  { id: 'satellite', label: '卫星' },
]

export const layerItems: LayerItem[] = [
  { id: 'lines', label: '电缆线路', icon: 'route' },
  { id: 'devices', label: '定位设备', icon: 'device-monitor' },
  { id: 'faults', label: '故障点', icon: 'lightning' },
  { id: 'warningAreas', label: '告警区域', icon: 'siren' },
  { id: 'boundary', label: '定位覆盖范围', icon: 'map-points' },
  { id: 'labels', label: '地名标注', icon: 'map-points' },
]
