export type LineStatus = 'normal' | 'warning' | 'fault'
export type LineNodeStatus = 'normal' | 'warning' | 'fault' | 'offline'

// 节点状态、线路事件和线路摘要共同构成一条线路的态势详情。
export interface SituationLineNode {
  id: string
  deviceId: string
  status: LineNodeStatus
  statusLabel: string
  batchProgress: string
  lastUpload: string
}

export interface LineEvent {
  id: string
  title: string
  detail: string
  time: string
  level: 'normal' | 'warning' | 'danger'
}

export interface SituationLine {
  id: string
  code: string
  name: string
  status: LineStatus
  statusLabel: string
  type: string
  length: string
  health: number
  lastUpdate: string
  nodes: SituationLineNode[]
  events: LineEvent[]
}
