import type { CableLine, Coordinate } from '@/domain/map/types'

// 街区节点和故障位置仅用于交互演示，波形入口指向已有的 V5 离线样本。
const coordinates: Coordinate[] = [
  [113.5413, 34.8305],
  [113.5438, 34.8305],
  [113.5458, 34.832],
  [113.5492, 34.832],
  [113.5514, 34.8335],
]
export const exampleLine: CableLine = {
  id: 'example-cable',
  name: '演示线路 A',
  length: '—',
  status: 'fault',
  statusLabel: '示例区段故障',
  statusDetail: '节点 03 至 04 · 演示定位',
  devices: coordinates.map((coordinate, i) => ({
    id: 'DEMO-0' + (i + 1),
    name: '演示节点 ' + (i + 1),
    sequence: i + 1,
    coordinate,
    status: 'online',
    statusLabel: '在线',
    latency: '—',
    lastUpload: '—',
  })),
  fault: {
    id: 'example-8245',
    title: '接触故障',
    level: 'critical',
    coordinate: [113.54774, 34.832],
    between: ['DEMO-03', 'DEMO-04'],
    referenceDevice: 'DEMO-03',
    distanceFromDevice: '177.46 m',
    occurredAt: '2026-08-29 15:16:11',
    locationStatus: '演示定位',
    confidence: '—',
    waveform: { device: 'v5:A', frameId: 8245 },
  },
}
