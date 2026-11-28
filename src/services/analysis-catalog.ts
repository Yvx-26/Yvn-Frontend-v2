import { apiRequest } from './http'
import { fetchHistoryWaveform } from './telemetry-api'
import { toSignedSample } from '../utils/waveform'
import {
  deviceLabel,
  isExample,
  type AnalysisWave,
  type FrameRow,
} from '../domain/analysis/measurement'

// 示例来自 EchoNet V5 第 83 轮验证结果。按需加载离线数据，设备 A/B 仅用于演示分组。
const examples = async () => (await import('../assets/analysis/v5-examples.json')).default
export async function deviceIds() {
  const response = await apiRequest<{ devices: string[] }>('/api/devices')
  return response.devices.map((id) => 'live:' + id)
}
export async function listFrames(device: string, before: number | null, signal: AbortSignal) {
  if (isExample(device)) {
    const rows = (await examples())
      .filter((c) => c.device === device.slice(3))
      .sort((a, b) => b.id - a.id)
    return {
      rows: rows.map(({ id, phase, time }) => ({ id, phase, time: time.replace('T', ' ') })),
      next: null,
    }
  }
  // 此处列出设备的全部上传记录；不带相间筛选时列表只提供帧号、时间和相间。
  const query = new URLSearchParams({ imei: deviceLabel(device), limit: '30' })
  if (before != null) query.set('before_id', String(before))
  const page = await apiRequest<{
    data: { ID: number; CABLE: string | null; CREATED_AT: string | null }[]
    next_before_id: number | null
  }>('/api/frames?' + query, { signal })
  return {
    rows: page.data.map((r) => ({ id: r.ID, phase: r.CABLE ?? '—', time: r.CREATED_AT ?? '—' })),
    next: page.data.length === 30 ? page.next_before_id : null,
  }
}
export async function readFrame(
  device: string,
  row: FrameRow,
  signal: AbortSignal,
): Promise<AnalysisWave> {
  if (isExample(device)) {
    const c = (await examples()).find((c) => c.id === row.id && c.device === device.slice(3))
    if (!c) throw Error('该示例记录不存在')
    return {
      ...row,
      phase: c.phase,
      time: c.time.replace('T', ' '),
      device,
      samples: Array.from(atob(c.samples), (b) => toSignedSample(b.charCodeAt(0))),
      reported: c.reported,
      reportedDistance: c.reportedDistance,
      periodNs: null,
      validation: { type: c.label, distance: c.knownDistance },
    }
  }
  // 只读取用户指定帧的 ADC 区，不使用包含协议头尾的原始报文作为波形。
  const frame = await fetchHistoryWaveform(deviceLabel(device), row.id, signal)
  if (frame.frame_id !== row.id || frame.imei !== deviceLabel(device))
    throw Error('未找到所选设备的这条上传记录')
  if (frame.frame_valid === false) throw Error('帧校验失败 · ' + (frame.frame_error || '协议无效'))
  const samples = frame.waveform_samples
  if (!samples?.length || !samples.every((v) => Number.isInteger(v) && v >= 0 && v <= 255))
    throw Error('该帧缺少有效 ADC 采样')
  return {
    ...row,
    device,
    phase: frame.phase_pair ?? row.phase,
    time: frame.created_at ?? row.time,
    samples: samples.map(toSignedSample),
    reported: frame.fault_type ?? null,
    reportedDistance: frame.fault_distance_m ?? null,
    periodNs: frame.dt_ns ?? null,
  }
}
// 只有显式点击解析才读取预计算结果，平台设备的帧不能套用验证集预测。
export async function examplePrediction(w: AnalysisWave) {
  const result = (await examples()).find(
    (c) => isExample(w.device) && c.device === w.device.slice(3) && c.id === w.id,
  )?.result
  if (!result) throw Error('该记录没有离线推理结果')
  return result
}
