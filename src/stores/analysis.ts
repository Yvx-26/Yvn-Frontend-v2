import { computed, ref, shallowRef } from 'vue'
import { defineStore } from 'pinia'
import { deviceIds, listFrames, readFrame, examplePrediction } from '../services/analysis-catalog'
import {
  calibratedResult,
  defaultCursors,
  isExample,
  measure,
  waveKey,
  type AnalysisRecord,
  type AnalysisWave,
  type ComparisonOptions,
  type Cursors,
  type FrameRow,
  type Prediction,
  type RecordKind,
  type WaveSnapshot,
} from '../domain/analysis/measurement'

const recordPrefix = 'platform.analysis.record.v1:'
const errorText = (e: unknown) => (e instanceof Error ? e.message : '读取失败，请重试')
// 每条记录使用独立的存储键，多标签页保存时不会覆盖彼此新增的记录。
function readRecords(): AnalysisRecord[] {
  const result: AnalysisRecord[] = []
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (!key?.startsWith(recordPrefix)) continue
      try {
        const r = JSON.parse(localStorage.getItem(key) ?? 'null')
        if (
          Array.isArray(r?.main?.wave?.samples) &&
          typeof r.main.wave.device === 'string' &&
          r.main.cursors &&
          r.options &&
          typeof r.at === 'string'
        )
          result.push(r)
      } catch {
        continue
      }
    }
  } catch {
    return []
  }
  return result.sort((a, b) => b.at.localeCompare(a.at))
}

// 工作台、对比分析和归档页共享选帧与人工草稿，模型结果仍按设备和帧号独立保存。
export const useAnalysisStore = defineStore('analysis', () => {
  const devices = ref<string[]>([]),
    device = ref(''),
    deviceError = ref(''),
    loadingDevices = ref(false)
  const rows = ref<FrameRow[]>([]),
    next = ref<number | null>(null),
    loadingRows = ref(false),
    listError = ref('')
  const currentId = ref<number | null>(null),
    referenceId = ref<number | null>(null)
  const current = shallowRef<AnalysisWave | null>(null),
    reference = shallowRef<AnalysisWave | null>(null)
  const frameError = ref(''),
    referenceError = ref(''),
    busyFrame = ref(false),
    busyReference = ref(false)
  const drafts = ref<Record<string, Cursors>>({}),
    predictions = ref<Record<string, Prediction>>({})
  const running = ref<Record<string, boolean>>({}),
    message = ref('')
  const options = ref<ComparisonOptions>({ layout: 'overlay', align: 'sample', full: false })
  const records = shallowRef<AnalysisRecord[]>(readRecords())
  let initialized = false,
    listRequest: AbortController | undefined
  const pending: { main?: AbortController; reference?: AbortController } = {}

  async function loadDevices() {
    if (loadingDevices.value) return
    initialized = true
    loadingDevices.value = true
    deviceError.value = ''
    try {
      devices.value = await deviceIds()
    } catch (e) {
      deviceError.value = errorText(e)
    } finally {
      loadingDevices.value = false
    }
    if (!device.value) {
      const initial = devices.value[0] ?? 'v5:A'
      await selectDevice(initial)
      if (device.value === initial && currentId.value === null && isExample(initial))
        await selectFrame(6753)
    }
  }
  function initialize() {
    if (!initialized) void loadDevices()
  }

  // 切换设备时立即清空选帧和旧请求；慢返回的数据只能写入其所属的设备与槽位。
  async function selectDevice(id: string) {
    listRequest?.abort()
    pending.main?.abort()
    pending.reference?.abort()
    device.value = id
    rows.value = []
    next.value = null
    listError.value = ''
    loadingRows.value = false
    current.value = null
    reference.value = null
    currentId.value = null
    referenceId.value = null
    frameError.value = ''
    referenceError.value = ''
    busyFrame.value = false
    busyReference.value = false
    message.value = ''
    options.value.align = 'sample'
    await loadRows()
  }
  async function loadRows() {
    if (!device.value || loadingRows.value) return
    const id = device.value,
      controller = new AbortController()
    listRequest = controller
    loadingRows.value = true
    listError.value = ''
    try {
      const page = await listFrames(id, next.value, controller.signal)
      if (controller.signal.aborted) return
      const seen = new Set(rows.value.map((r) => r.id))
      rows.value.push(...page.rows.filter((r) => !seen.has(r.id)))
      next.value = page.next
    } catch (e) {
      if (!controller.signal.aborted) listError.value = errorText(e)
    } finally {
      if (!controller.signal.aborted) loadingRows.value = false
    }
  }
  async function selectFrame(id: number | null, slot: 'main' | 'reference' = 'main') {
    pending[slot]?.abort()
    const isMain = slot === 'main',
      selected = isMain ? currentId : referenceId,
      frame = isMain ? current : reference
    const error = isMain ? frameError : referenceError,
      busy = isMain ? busyFrame : busyReference
    if (isMain && id === referenceId.value) void selectFrame(null, 'reference')
    if (!isMain && id === currentId.value) id = null
    selected.value = id
    frame.value = null
    error.value = ''
    busy.value = false
    message.value = ''
    options.value.align = 'sample'
    if (id == null) return
    const row = rows.value.find((r) => r.id === id) ?? { id, phase: '—', time: '—' }
    const controller = new AbortController()
    pending[slot] = controller
    busy.value = true
    try {
      const wave = await readFrame(device.value, row, controller.signal)
      if (controller.signal.aborted) return
      drafts.value[waveKey(wave)] ??= defaultCursors(wave)
      if (!rows.value.some((r) => r.id === id))
        rows.value.push({ id, phase: wave.phase, time: wave.time })
      frame.value = wave
    } catch (e) {
      if (!controller.signal.aborted) error.value = errorText(e)
    } finally {
      if (!controller.signal.aborted) busy.value = false
    }
  }
  function snapshot(wave: AnalysisWave | null): WaveSnapshot | null {
    if (!wave) return null
    const key = waveKey(wave),
      cursors = drafts.value[key]!
    return { wave, cursors, prediction: calibratedResult(predictions.value[key] ?? null, cursors) }
  }
  const main = computed(() => snapshot(current.value)),
    second = computed(() => snapshot(reference.value))

  async function analyze(wave: AnalysisWave) {
    const key = waveKey(wave)
    if (!isExample(wave.device) || running.value[key] || predictions.value[key]) return
    running.value[key] = true
    message.value = ''
    try {
      predictions.value[key] = await examplePrediction(wave)
    } catch (e) {
      if (current.value === wave || reference.value === wave) message.value = errorText(e)
    } finally {
      delete running.value[key]
    }
  }

  // 归档复制两帧与当时的参数，之后移动游标或切换参考帧都不会改写历史结果。
  function save(kind: RecordKind) {
    const source = main.value
    if (!source) return
    if ((kind === '模型解析' || kind === '待复核') && !source.prediction) return
    if (kind === '双帧对比' && !second.value) return
    if (
      kind === '行波测距' &&
      measure(source.cursors, source.wave.samples.length).distance == null &&
      source.prediction?.distance_m == null
    )
      return
    const record: AnalysisRecord = JSON.parse(
      JSON.stringify({
        at: new Date().toISOString(),
        kind,
        main: source,
        reference: kind === '双帧对比' ? second.value : null,
        options: options.value,
      }),
    )
    const nextRecords = [record, ...records.value]
    records.value = nextRecords
    try {
      const suffix = Array.from(crypto.getRandomValues(new Uint32Array(2))).join('-')
      localStorage.setItem(recordPrefix + record.at + '-' + suffix, JSON.stringify(record))
      message.value = '已保存，可在解析记录中回看。'
    } catch {
      message.value = '本次会话已保存。浏览器存储不可用，刷新后可能丢失本条记录。'
    }
  }
  return {
    devices,
    device,
    deviceError,
    loadingDevices,
    rows,
    next,
    loadingRows,
    listError,
    currentId,
    referenceId,
    current,
    reference,
    frameError,
    referenceError,
    busyFrame,
    busyReference,
    main,
    second,
    predictions,
    running,
    message,
    options,
    records,
    initialize,
    loadDevices,
    selectDevice,
    loadRows,
    selectFrame,
    analyze,
    save,
  }
})
