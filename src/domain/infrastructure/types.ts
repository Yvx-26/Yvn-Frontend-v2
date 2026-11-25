export type InfrastructureCoordinate = [number, number]
export type ManagedLineType = 'submarine' | 'land' | 'hybrid'
export type ManagedLineState = 'enabled' | 'verification' | 'draft'
export type ManagedDeviceState = 'online' | 'warning' | 'offline'
export type ManagedDeviceCategory = 'monitor' | 'locator' | 'integrated'
export type ManagedDeviceProtocol = 'MQTT' | 'TCP' | 'HTTP'

// 将设备网络与采集参数分开建模，定位设备可以没有采集配置。
export interface DeviceNetworkConfig {
  accessMode: 'ethernet' | 'cellular' | 'fiber'
  protocol: ManagedDeviceProtocol
  ipAddress: string
  serverPort: string
  uploadTopic: string
  heartbeatSeconds: string
  retrySeconds: string
  timeoutSeconds: string
  offlineThresholdSeconds: string
}

export interface DeviceAcquisitionConfig {
  batchSize: number
  uploadMode: 'complete-batch' | 'sequential'
  batchTimeoutSeconds: string
  missingDataPolicy: 'mark-and-upload' | 'wait-for-completion'
  sampleRate: string
  triggerThreshold: string
  offlineCacheBatches: string
  backfillEnabled: boolean
}

// 设备档案包含所属线路和定位关联，只有在线路节点中才附加顺序。
export interface ManagedDevice {
  id: string
  name: string
  category: ManagedDeviceCategory
  lineId: string
  position: string
  coordinate: InfrastructureCoordinate
  linkedLocatorId: string
  state: ManagedDeviceState
  enabled: boolean
  lastSeen: string
  latencyMs: number | null
  signalDbm: number | null
  firmwareVersion: string
  updatedAt: string
  network: DeviceNetworkConfig
  acquisition: DeviceAcquisitionConfig | null
}

export interface BoundLineDevice extends ManagedDevice {
  sequence: number
}

// 设备保存请求只携带配置字段，在线状态、最近上报时间等由运行数据维护。
export type DeviceConfiguration = Omit<
  ManagedDevice,
  'state' | 'lastSeen' | 'latencyMs' | 'signalDbm' | 'updatedAt'
>

export interface ManagedLine {
  id: string
  name: string
  type: ManagedLineType
  lengthM: string
  description: string
  state: ManagedLineState
  updatedAt: string
  devices: BoundLineDevice[]
}
