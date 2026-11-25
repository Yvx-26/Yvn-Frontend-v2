import type { CableLineStatus } from '../../../domain/map/types'

// 底图模式、覆盖物开关和线路状态过滤分别建模，供控制面板与地图同步。
export type BaseMapType = 'standard' | 'dark' | 'satellite'
export type MapLayerKey = 'lines' | 'devices' | 'faults' | 'warningAreas' | 'boundary' | 'labels'

export type LayerVisibility = Record<MapLayerKey, boolean>
export type StatusVisibility = Record<CableLineStatus, boolean>

export interface LayerItem {
  id: MapLayerKey
  label: string
  icon: string
}

export interface BaseMapOption {
  id: BaseMapType
  label: string
}
