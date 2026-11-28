import type { BaseMapType, MapLayerKey } from '@/domain/map/layers'

export interface LayerItem {
  id: MapLayerKey
  label: string
  icon: string
}

export interface BaseMapOption {
  id: BaseMapType
  label: string
}
