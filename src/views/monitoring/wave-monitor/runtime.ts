import type { ManagedDevice } from '../../../domain/infrastructure/types'
import type { WaveMonitorRuntime } from './types'

// 按设备初始化空波形、相间判定和接收事件，等待实时查询填入第一帧。
export function createWaveMonitorRuntimes(devices: ManagedDevice[]) {
  const monitorDevices = devices.filter((device) => device.category !== 'locator')

  return Object.fromEntries(
    monitorDevices.map((device) => {
      const runtime: WaveMonitorRuntime = {
        batchId: '等待真实波形',
        receiveTime: '--',
        frameId: null,
        frameValid: null,
        frameError: '',
        phase: null,
        faultType: null,
        faultDistanceM: null,
        interphaseResults: {},
        phaseStates: {},
        waveformSamples: [],
        events: [],
      }

      return [device.id, runtime]
    }),
  ) as Record<string, WaveMonitorRuntime>
}
