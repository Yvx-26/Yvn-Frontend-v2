import type { ManagedDeviceCategory } from '../../../domain/infrastructure/types'

export type DeviceMonitorFilter = 'all' | ManagedDeviceCategory
export type DeviceDetailTab = 'events' | 'config'

// 设备详情按终端保存最近读帧状态和带时间的采集事件。
export interface DeviceMonitorEvent {
  id: string
  level: 'normal' | 'info' | 'warning'
  title: string
  description: string
  time: string
}

export interface DeviceMonitorRuntime {
  frameId: string
  pointCount: number
  frameValid: boolean | null
  frameError: string
  events: DeviceMonitorEvent[]
}
