// 接收趋势、线路流量和上报记录分别供趋势图、排行与明细面板消费。
export interface TrendPoint {
  label: string
  value: number
}

export interface LineVolume {
  id: string
  name: string
  value: number
}

export interface OperationRecord {
  id: string
  title: string
  detail: string
  time: string
  level: 'normal' | 'warning'
}

export interface OperationSummaryItem {
  id: string
  label: string
  value: string
  warning?: boolean
}
