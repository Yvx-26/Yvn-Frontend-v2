// 帧号须与数据源及设备一起标识一条波形，实测记录和离线样本可以有相同的编号。
export interface FrameRow {
  id: number
  phase: string
  time: string
}
export interface AnalysisWave extends FrameRow {
  device: string
  samples: number[]
  reported: string | null
  reportedDistance: number | null
  periodNs: number | null
  validation?: { type: string; distance: number | null }
}

// 接口返回的候选点可能为空。分类、回波确认和标定范围分别参与界面判读。
export interface Prediction {
  class: string
  class_probabilities: Record<string, number>
  tx_score: number
  fault_score: number
  terminal_score: number
  tx_sample: number | null
  fault_sample: number | null
  terminal_sample: number | null
  delay_samples: number | null
  distance_m: number | null
  within_calibration_fit_range: boolean | null
  status: string
}
export const faultNames: Record<string, string> = {
  NORMAL: '正常',
  OPEN: '开路',
  SHORT: '短路',
  CONTACT: '接触故障',
  LEAK: '泄漏故障',
}
export const statusNames: Record<string, string> = {
  localized: '已定位',
  normal: '正常线路',
  uncalibrated: '缺少标定',
  fault_echo_not_confirmed: '故障回波未确认',
  tx_not_confirmed: '发射脉冲未确认',
  no_valid_post_tx_samples: '发射后有效样本不足',
}
export const faultName = (type: string | null) => (type ? (faultNames[type] ?? type) : '—')
export const numberText = (value: number | null | undefined, digits = 2) =>
  value == null ? '—' : value.toFixed(digits)
export const distanceText = (value: number | null | undefined) =>
  value == null ? '—' : numberText(value) + ' m'
export const waveKey = (w: Pick<AnalysisWave, 'device' | 'id'>) => JSON.stringify([w.device, w.id])

export interface Cursors {
  a: number | null
  b: number | null
  method: 'calibration' | 'velocity'
  period: number | null
  speed: number | null
  calibrated: boolean
}
export const calibration = {
  slope: 1.0124345686247542,
  intercept: 6.613609365282429,
  min: 200,
  max: 600,
}
export const inFit = (d: number) => d >= calibration.min && d <= calibration.max
export const isExample = (device: string) => device.startsWith('v5:')
export const deviceLabel = (device: string) =>
  isExample(device) ? '演示设备 ' + device.slice(3) : device.slice(5)
export function defaultCursors(w: AnalysisWave): Cursors {
  return {
    a: null,
    b: null,
    method: isExample(w.device) ? 'calibration' : 'velocity',
    period: w.periodNs,
    speed: null,
    calibrated: isExample(w.device),
  }
}
export const validPoint = (point: number | null, length: number) =>
  point !== null && Number.isInteger(point) && point >= 0 && point < length
// 双游标要求反射峰晚于发射峰；传播公式先将纳秒换为微秒，再折半往返距离。
export function measure(h: Cursors, length: number) {
  const empty = { distance: null, delay: null }
  if (h.a == null || h.b == null) return { ...empty, note: '请选择发射峰 A 和故障反射峰 B。' }
  if (!validPoint(h.a, length) || !validPoint(h.b, length))
    return { ...empty, note: '点号须为 0 至 ' + (length - 1) + ' 之间的整数。' }
  if (h.b <= h.a) return { ...empty, note: '故障反射峰 B 必须位于发射峰 A 之后。' }
  const delay = h.b - h.a
  if (h.method === 'calibration') {
    if (!h.calibrated)
      return { distance: null, delay, note: '请选择适用的电缆标定，或使用波速换算。' }
    const distance = calibration.slope * delay + calibration.intercept
    return {
      distance,
      delay,
      note: inFit(distance) ? '位于 200–600 m 标定范围内' : '标定范围外 · 外推值',
    }
  }
  if (!(h.period != null && h.period > 0 && h.speed != null && h.speed > 0))
    return { distance: null, delay, note: '请填写有效的采样周期与电缆传播速度。' }
  const distance = (((delay * h.period) / 1000) * h.speed) / 2
  return Number.isFinite(distance)
    ? { distance, delay, note: '按往返传播时间换算' }
    : { distance: null, delay, note: '换算结果超出有效数值范围。' }
}

// 取消标定时仍可查看已经确认的点位与点差，模型米数和范围标记随之清空。
export function calibratedResult(p: Prediction | null, h: Cursors): Prediction | null {
  if (!p || h.calibrated || p.status !== 'localized') return p
  return { ...p, status: 'uncalibrated', distance_m: null, within_calibration_fit_range: null }
}
export interface PlotMarker {
  point: number
  label: string
  name: string
  color: string
  manual?: boolean
}
export const landmarks = [
  { name: '发射脉冲', label: 'T', key: 'tx', color: '#80adff' },
  { name: '故障回波', label: 'F', key: 'fault', color: '#ffbc79' },
  { name: '末端回波', label: 'E', key: 'terminal', color: '#b7a7f5' },
] as const
// V5 的分类概率参与类别排序，三项检测分数则独立与各自的确认阈值比较。
export const detectionThreshold = 0.5
export function rankedClasses(p: Prediction) {
  return Object.entries(p.class_probabilities).sort((a, b) => b[1] - a[1])
}
export function landmarkReadings(p: Prediction) {
  return landmarks.map((m) => ({ ...m, point: p[`${m.key}_sample`], score: p[`${m.key}_score`] }))
}
export function markers(p: Prediction | null, h?: Cursors, length = 0) {
  const values: PlotMarker[] = []
  if (p)
    for (const mark of landmarks) {
      const point = p[`${mark.key}_sample`]
      if (point !== null) values.push({ ...mark, point })
    }
  if (h)
    for (const key of ['a', 'b'] as const) {
      const point = h[key]
      if (point !== null && validPoint(point, length))
        values.push({
          point,
          label: key.toUpperCase(),
          name: key === 'a' ? '人工发射峰' : '人工故障反射峰',
          color: '#f3d183',
          manual: true,
        })
    }
  return values
}
export interface WaveSnapshot {
  wave: AnalysisWave
  cursors: Cursors
  prediction: Prediction | null
}
// 共享绘图区的坐标范围，用于双帧联动；不改变原始采样点和保存的解析结果。
export interface WaveViewport {
  x: [number, number]
  y: [number, number]
}
export function origin(s: WaveSnapshot | null) {
  if (!s) return null
  return validPoint(s.cursors.a, s.wave.samples.length)
    ? s.cursors.a
    : (s.prediction?.tx_sample ?? null)
}
export interface ComparisonOptions {
  layout: 'overlay' | 'split'
  align: 'sample' | 'tx'
  full: boolean
}
export type RecordKind = '模型解析' | '待复核' | '行波测距' | '双帧对比'
export interface AnalysisRecord {
  at: string
  kind: RecordKind
  main: WaveSnapshot
  reference: WaveSnapshot | null
  options: ComparisonOptions
}
