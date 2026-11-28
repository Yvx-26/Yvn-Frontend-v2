import type { CableLine, Coordinate } from '@/domain/map/types'
import { cableLineStyles } from '@/domain/map/lines'
import type { AMapNamespace } from './types'

// 告警面沿用图层页的显示半径，优先使用故障坐标，否则围绕已上报告警的节点绘制。
export function warningArea(api: AMapNamespace, line: CableLine) {
  const center =
    line.fault?.coordinate ??
    (line.status === 'warning'
      ? line.devices.find((device) => device.status === 'warning')?.coordinate
      : undefined)
  if (!center) return
  return new api.Circle({
    center,
    radius: line.fault ? 2700 : 1800,
    fillColor: cableLineStyles.warning.color,
    fillOpacity: 0.1,
    strokeColor: cableLineStyles.warning.color,
    strokeOpacity: 0.8,
    strokeWeight: 2,
    strokeStyle: 'dashed',
    zIndex: 30,
  })
}

// 定位覆盖框由当前地图的节点范围计算，业务数据变化时与线路一同重绘。
export function coverageBoundary(api: AMapNamespace, points: Coordinate[]) {
  if (!points.length) return
  const x = points.map((point) => point[0]),
    y = points.map((point) => point[1])
  const left = Math.min(...x) - 0.003,
    right = Math.max(...x) + 0.003
  const top = Math.max(...y) + 0.003,
    bottom = Math.min(...y) - 0.003
  return new api.Polyline({
    path: [
      [left, top],
      [right, top],
      [right, bottom],
      [left, bottom],
      [left, top],
    ],
    strokeColor: '#778bff',
    strokeOpacity: 0.7,
    strokeWeight: 2,
    strokeStyle: 'dashed',
    zIndex: 24,
    clickable: false,
  })
}
