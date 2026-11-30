import type { ManagedLine } from '../../../domain/infrastructure/types'
import type { CableLineState } from '../../../domain/map/types'

// 线路列表、地图和概况共用同一份档案与健康状态。
export interface LineMonitorLineView extends CableLineState {
  line: ManagedLine
  onlineCount: number
}

export interface LineEvent {
  id: string
  title: string
  detail: string
  time: string
  level: 'normal' | 'warning' | 'danger'
}

// 最新帧摘要用于侧栏事件和 JSON 快照导出，页面不再单独展示批次统计面板。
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
