export type MetricTone = 'primary' | 'success' | 'warning'

// 总览指标和波形预览分别携带显示所需的读数、单位及帧标识。
export interface OverviewMetric {
  id: string
  label: string
  value: string
  suffix: string
  icon: string
  tone: MetricTone
  note: string
}

export interface MonitoringFrame {
  id: string
  deviceId: string
  samples: number[]
  min: number
  max: number
  error: string
}

// 设备摘要与告警条目分别供右侧状态列表和事件面板使用。
export interface MonitoredDevice {
  id: string
  name: string
  area: string
  status: 'online' | 'offline'
  latency: string
}

export interface OverviewAlarm {
  id: string
  title: string
  location: string
  time: string
  level: 'critical' | 'warning'
}
