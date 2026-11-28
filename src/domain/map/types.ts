import type { InfrastructureCoordinate } from '../infrastructure/types'
export type Coordinate = InfrastructureCoordinate
export type DeviceMapStatus = 'online' | 'warning' | 'offline'
export type CableLineStatus = 'normal' | 'warning' | 'draft' | 'fault'

export interface CableLineState {
  status: CableLineStatus
  statusLabel: string
  statusDetail: string
}

// 地图节点和故障位置分别携带详情面板需要的设备或事件信息。
export interface PositioningDevice {
  id: string
  name: string
  sequence: number
  coordinate: Coordinate
  status: DeviceMapStatus
  statusLabel: string
  latency: string
  lastUpload: string
}

export interface LocatedFault {
  id: string
  title: string
  level: 'critical' | 'warning'
  coordinate: Coordinate
  between: [string, string]
  distanceFromDevice: string
  referenceDevice?: string
  waveform?: { device: string; frameId: number }
  occurredAt: string
  locationStatus: string
  confidence: string
}

export interface CableLine extends CableLineState {
  id: string
  name: string
  length: string
  devices: PositioningDevice[]
  fault?: LocatedFault
}

// 用 kind 区分用户选中的地图对象，使点击结果能定位到对应线路。
export type MapSelection =
  | {
      kind: 'fault'
      line: CableLine
      fault: LocatedFault
    }
  | {
      kind: 'device'
      line: CableLine
      device: PositioningDevice
    }
  | null
