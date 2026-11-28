import { apiRequest } from './http'

// 总览、设备和地图分别接收计数、波形活动和定位记录。
export interface DashboardSummary {
  device_total: number
  wave_today: number
  location_today: number
  alarm_count: number
}

export interface DashboardDevice {
  imei: string
  cable_key: string | null
  cable_name: string | null
  last_wave_time: string | null
  online: boolean
  age_seconds?: number | null
}

export interface DashboardMapPoint {
  imei: string
  lng: number
  lat: number
  ts: number | null
  updated_at: string | null
  cable_key: string | null
  cable_name: string | null
  online: boolean
  age_seconds: number | null
}

// 各相间最近一次判定独立于当前显示的波形帧。
export interface PhaseLatestState {
  frame_id: number | null
  created_at: string | null
  frame_valid: boolean
  frame_error: string | null
  result: InterphaseFaultResult | null
}

export interface WaveformFrame {
  dt_ns?: number
  phase_states?: Record<string, PhaseLatestState>
  frame_id: number | null
  imei: string
  cable?: string | null
  phase_pair?: string | null
  phase_pair_code?: number | null
  fault_type?: string | null
  fault_distance_m?: number | null
  interphase_results?: Record<string, InterphaseFaultResult>
  device_reported_cable_length_m?: number | null
  frame_valid?: boolean
  frame_error?: string | null
  created_at?: string | null
  points: number
  waveform_points: number
  min?: number
  max?: number
  samples: number[]
  waveform_samples: number[]
}

export interface InterphaseFaultResult {
  type: string
  code: number
  distance_m: number | null
  distance_raw: number
}

// 运行态势接口同时返回汇总指标、时段趋势、线路流量及近期记录。
export interface OperationDashboard {
  wave_today: number
  average_interval_seconds: number
  online_devices: number
  device_total: number
  online_rate: number
  receive_trend: Array<{ label: string; value: number }>
  line_volumes: Array<{ id: string; name: string; value: number }>
  records: Array<{
    id: string
    imei: string
    phase: string | null
    created_at: string | null
  }>
}

export function fetchDashboardSummary(signal?: AbortSignal) {
  return apiRequest<DashboardSummary>('/api/dashboard/summary', { signal })
}

export function fetchDashboardDevices(signal?: AbortSignal) {
  return apiRequest<DashboardDevice[]>('/api/dashboard/devices', { signal })
}

export function fetchDashboardMap(signal?: AbortSignal) {
  return apiRequest<DashboardMapPoint[]>('/api/dashboard/map', { signal })
}

// 可用相间限定实时查询，也可同时请求其他相间的最新状态。
export function fetchLatestWaveform(
  imei: string,
  phasePair?: string | null,
  signal?: AbortSignal,
  includePhaseStates = false,
) {
  const query = new URLSearchParams({ imei })
  if (phasePair) query.set('phase_pair', phasePair)
  if (includePhaseStates) query.set('include_phase_states', 'true')
  return apiRequest<WaveformFrame>(`/api/dashboard/wave/latest?${query.toString()}`, { signal })
}

export interface WaveHistoryFrame {
  ID: number
  IMEI: string
  CABLE: string
  PAYLOAD_LEN: number
  CREATED_AT: string | null
  frame_valid: boolean
  frame_error: string | null
  fault_type: string | null
  fault_distance_m: number | null
}

// 以页末帧号向前翻阅相间历史，选中记录后再按编号读取波形。
export function fetchWaveHistory(
  imei: string,
  phase: string,
  beforeId: number | null,
  signal?: AbortSignal,
) {
  const query = new URLSearchParams({ imei, phase_pair: phase, limit: '30' })
  if (beforeId !== null) query.set('before_id', String(beforeId))
  return apiRequest<{ data: WaveHistoryFrame[]; next_before_id: number | null }>(
    `/api/frames?${query}`,
    { signal },
  )
}

export function fetchHistoryWaveform(imei: string, frameId: number, signal?: AbortSignal) {
  const query = new URLSearchParams({ imei, frame_id: String(frameId) })
  return apiRequest<WaveformFrame>(`/api/waveform?${query}`, { signal })
}

export function fetchOperationDashboard(signal?: AbortSignal) {
  return apiRequest<OperationDashboard>('/api/dashboard/operation', { signal })
}
