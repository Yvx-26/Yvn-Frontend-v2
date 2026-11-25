import type { ManagedDevice, ManagedLine } from '../domain/infrastructure/types'
import { apiRequest } from './http'
import { deviceConfiguration } from '../domain/infrastructure/helpers'

interface InfrastructureSnapshot {
  devices: ManagedDevice[]
  lines: ManagedLine[]
}

// 同次请求获取线路与设备，避免页面分别读取时拼出过期的绑定关系。
export function fetchInfrastructure(signal?: AbortSignal) {
  return apiRequest<InfrastructureSnapshot>('/api/infrastructure', { signal })
}

// 路径保留编辑前的设备编号，请求体提交修改后的编号和配置。
export function putDevice(device: ManagedDevice, previousId?: string) {
  const pathId = encodeURIComponent(previousId || device.id)
  return apiRequest<ManagedDevice>(`/api/infrastructure/devices/${pathId}`, {
    method: 'PUT',
    body: JSON.stringify(deviceConfiguration(device)),
  })
}

// 线路只提交节点编号和顺序，设备的其他配置由后端读取当前档案。
export function putLine(line: ManagedLine, previousId?: string) {
  const pathId = encodeURIComponent(previousId || line.id)
  return apiRequest<ManagedLine>(`/api/infrastructure/lines/${pathId}`, {
    method: 'PUT',
    body: JSON.stringify({
      ...line,
      devices: line.devices.map(({ id, sequence }) => ({ id, sequence })),
    }),
  })
}
