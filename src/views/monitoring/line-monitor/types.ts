import type { ManagedLine } from '../../../domain/infrastructure/types'
import type { CableLineState } from '../../../domain/map/types'

// 列表使用线路档案和健康状态，批次面板使用该线路监测设备的最新帧摘要。
export interface LineMonitorLineView extends CableLineState {
  line: ManagedLine
  onlineCount: number
}

export interface LineBatchRuntime {
  frameError?: string
  lineId: string
  monitorDeviceId: string
  frameId: string
  phase: string
  pointCount: number
  min: number
  max: number
  peakAbs: number
  completeness: number
  primaryEvent: string
  secondaryEvent: string
}
