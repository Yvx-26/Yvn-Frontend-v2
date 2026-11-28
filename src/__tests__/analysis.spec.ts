import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useAnalysisStore } from '../stores/analysis'
import * as catalog from '../services/analysis-catalog'
import { measure, type Cursors } from '../domain/analysis/measurement'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})
afterEach(() => vi.restoreAllMocks())

describe('智能解析', () => {
  it('选择波形只读取采样，模型结果须显式触发并按帧保留', async () => {
    const s = useAnalysisStore()
    await s.selectDevice('v5:A')
    await s.selectFrame(6753)
    expect(s.main?.wave.samples).toHaveLength(4000)
    expect(s.main?.prediction).toBeNull()
    await s.analyze(s.current!)
    expect(s.main?.prediction?.distance_m).toBeCloseTo(205.94, 2)
    await s.selectFrame(8245)
    expect(s.main?.prediction).toBeNull()
    await s.selectDevice('v5:B')
    await s.selectFrame(100)
    await s.analyze(s.current!)
    expect(s.main?.prediction?.terminal_sample).not.toBeNull()
    expect(s.main?.prediction?.distance_m).toBeNull()
  })

  it('忽略切换设备前尚未返回的波形', async () => {
    const s = useAnalysisStore()
    await s.selectDevice('v5:A')
    const old = await catalog.readFrame('v5:A', s.rows[0]!, new AbortController().signal)
    let release!: () => void
    vi.spyOn(catalog, 'readFrame').mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = () => resolve(old)
        }),
    )
    const reading = s.selectFrame(old.id)
    await s.selectDevice('v5:B')
    await s.selectFrame(100)
    release()
    await reading
    expect(s.main?.wave.id).toBe(100)
    expect(s.main?.wave.device).toBe('v5:B')
  })

  it('按纳秒与每微秒波速计算往返距离，并拦截颠倒或越界的点号', () => {
    const cursors: Cursors = {
      a: 60,
      b: 260,
      period: 10,
      speed: 160,
      method: 'velocity',
      calibrated: false,
    }
    expect(measure(cursors, 4000).distance).toBe(160)
    for (const b of [60, 50, 4000, 60.5, null])
      expect(measure({ ...cursors, b }, 4000).distance).toBeNull()
    expect(measure({ ...cursors, method: 'calibration' }, 4000).distance).toBeNull()
  })

  it('归档保留保存时的游标与参考帧，重新进入后仍可回看', async () => {
    const s = useAnalysisStore()
    await s.selectDevice('v5:A')
    await s.selectFrame(6753)
    await s.selectFrame(8245, 'reference')
    s.main!.cursors.a = 63
    s.main!.cursors.b = 260
    s.save('行波测距')
    s.options.layout = 'split'
    s.save('双帧对比')
    s.main!.cursors.a = 100
    setActivePinia(createPinia())
    const restored = useAnalysisStore().records
    expect(restored).toHaveLength(2)
    expect(restored.find((r) => r.kind === '行波测距')?.main.cursors.a).toBe(63)
    expect(restored.find((r) => r.kind === '双帧对比')?.reference?.wave.id).toBe(8245)
  })
})
