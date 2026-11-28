import type { CableLineStatus } from './types'

export type BaseMapType = 'standard' | 'dark' | 'satellite'
export type MapLayerKey = 'lines' | 'devices' | 'faults' | 'warningAreas' | 'boundary' | 'labels'
export type LayerVisibility = Record<MapLayerKey, boolean>
export type StatusVisibility = Record<CableLineStatus, boolean>
