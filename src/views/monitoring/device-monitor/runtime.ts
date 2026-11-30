import type { ManagedDevice } from '../../../domain/infrastructure/types'
import type { DeviceMonitorRuntime } from './types'

// 每台设备独立保存最近读帧结果，切换设备时不会串用另一台的事件。
export function createDeviceMonitorRuntimes(devices: ManagedDevice[]) {
  return Object.fromEntries(
    devices.map((device) => {
      const runtime: DeviceMonitorRuntime = {
        frameId: '--',
        pointCount: 0,
        frameValid: null,
        frameError: '',
        events: [],
      }
      return [device.id, runtime]
    }),
  ) as Record<string, DeviceMonitorRuntime>
}
