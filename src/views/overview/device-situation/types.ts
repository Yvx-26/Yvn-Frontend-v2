export type DeviceStatus = 'online' | 'warning' | 'offline'

// 将帧统计和设备通信状态组合为设备态势页的列表与详情数据。
export interface DeviceFrame {
  id: string
  phase: string
  pointCount: number
  min: number
  max: number
  peakAbs: number
  completeness: number
}

export interface SituationDevice {
  id: string
  name: string
  line: string
  position: string
  status: DeviceStatus
  statusLabel: string
  latency: string
  lastUpload: string
  frame: DeviceFrame
  connectionRate: string
  qualityTrend: number[]
}
