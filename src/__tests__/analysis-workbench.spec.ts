import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory } from 'vue-router'
import { createAppRouter } from '../router'
import { useAnalysisStore } from '../stores/analysis'
import * as catalog from '../services/analysis-catalog'
import AnalysisWorkbench from '../views/analysis/AnalysisWorkbench.vue'
import WaveChart from '../views/analysis/components/WaveChart.vue'

enableAutoUnmount(afterEach)
beforeEach(() => {
  localStorage.clear()
  vi.spyOn(catalog, 'deviceIds').mockResolvedValue([])
})
afterEach(() => vi.restoreAllMocks())

async function setup(path = '/analysis/workbench?device=v5:A&frame=8245') {
  const pinia = createPinia()
  const store = useAnalysisStore(pinia)
  const router = createAppRouter(createMemoryHistory())
  await router.push(path)
  await router.isReady()
  const wrapper = mount(AnalysisWorkbench, { global: { plugins: [pinia, router] } })
  await vi.waitFor(() => expect(store.main).not.toBeNull())
  await flushPromises()
  const chooseStep = async (index: number) => {
    await wrapper.findAll('.aw-steps button')[index]!.trigger('click')
    await flushPromises()
  }
  return { wrapper, router, store, chooseStep }
}

describe('解析工作台', () => {
  it.each([
    ['waves', 'model'],
    ['ranging', 'peaks'],
    ['diagnosis', 'conclusion'],
  ])('兼容原 %s 入口并保留记录与操作步骤', async (legacy, step) => {
    const prediction = vi.spyOn(catalog, 'examplePrediction')
    const { wrapper, router, store } = await setup(
      `/analysis/${legacy}?device=v5:A&frame=8245#record`,
    )
    expect(router.currentRoute.value.path).toBe('/analysis/workbench')
    expect(router.currentRoute.value.query.step).toBe(step)
    expect(router.currentRoute.value.hash).toBe('#record')
    expect(store.main?.wave.id).toBe(8245)
    expect(store.main?.prediction).toBeNull()
    expect(wrapper.findAllComponents(WaveChart)).toHaveLength(1)
    expect(prediction).not.toHaveBeenCalled()
  })

  it('共用一张波形完成判断、选峰、换算、研判和归档，切步骤不重读波形', async () => {
    const read = vi.spyOn(catalog, 'readFrame')
    const prediction = vi.spyOn(catalog, 'examplePrediction')
    const { wrapper, store, chooseStep } = await setup()
    const chart = wrapper.getComponent(WaveChart).get('svg').element
    const reads = read.mock.calls.length
    await wrapper
      .findAll('button')
      .find((button) => button.text() === '运行模型判断')!
      .trigger('click')
    await vi.waitFor(() => expect(store.main?.prediction).not.toBeNull())
    expect(wrapper.findAll('.aw-model-result .an-score')).toHaveLength(5)
    await chooseStep(1)
    wrapper.getComponent(WaveChart).vm.$emit('pick', 60)
    await flushPromises()
    wrapper.getComponent(WaveChart).vm.$emit('pick', 260)
    await flushPromises()
    expect(store.main?.cursors.a).toBe(60)
    expect(store.main?.cursors.b).toBe(260)
    await chooseStep(2)
    await wrapper.get('.aw-distance-controls select').setValue('velocity')
    const inputs = wrapper.findAll('.aw-distance-controls input')
    await inputs[0]!.setValue(10)
    await inputs[1]!.setValue(160)
    expect(wrapper.get('.aw-manual-value').text()).toBe('160.00 m')
    await wrapper
      .findAll('button')
      .find((button) => button.text() === '保存测距记录')!
      .trigger('click')
    expect(store.records[0]?.main.cursors).toMatchObject({
      a: 60,
      b: 260,
      method: 'velocity',
      speed: 160,
      period: 10,
    })
    await chooseStep(3)
    expect(wrapper.get('.aw-decision').text()).toContain('接触故障')
    expect(wrapper.get('.aw-decision').text()).toContain('160.00 m')
    expect(wrapper.findAll('.aw-score-reading')).toHaveLength(3)
    await wrapper
      .findAll('button')
      .find((button) => button.text() === '加入待复核')!
      .trigger('click')
    expect(store.records[0]?.kind).toBe('待复核')
    expect(wrapper.getComponent(WaveChart).get('svg').element).toBe(chart)
    expect(wrapper.findAllComponents(WaveChart)).toHaveLength(1)
    expect(read).toHaveBeenCalledTimes(reads)
    expect(prediction).toHaveBeenCalledTimes(1)
  })

  it('切换记录使用各自的人工草稿，地址与所选帧同步', async () => {
    const { wrapper, router, store, chooseStep } = await setup()
    await chooseStep(1)
    await wrapper.findAll('.aw-peak-inputs input')[0]!.setValue(62)
    await wrapper.findAll('.aw-peak-inputs input')[1]!.setValue(232)
    const pickRecord = async (id: number) => {
      await wrapper
        .findAll('.aw-records .an-file')
        .find((button) => button.text().includes('#' + id))!
        .trigger('click')
      await vi.waitFor(() => expect(store.main?.wave.id).toBe(id))
      await flushPromises()
    }
    await pickRecord(6753)
    expect(store.main?.cursors.a).toBeNull()
    expect(store.main?.prediction).toBeNull()
    expect(router.currentRoute.value.query.frame).toBe('6753')
    await pickRecord(8245)
    expect(store.main?.cursors).toMatchObject({ a: 62, b: 232 })
    expect(router.currentRoute.value.query.frame).toBe('8245')
    expect(wrapper.findAllComponents(WaveChart)).toHaveLength(1)
  })

  it('线上帧可直接人工换算，并拦截反射峰颠倒，读取不触发模型', async () => {
    vi.spyOn(catalog, 'listFrames').mockResolvedValue({
      rows: [{ id: 99, phase: 'A-B', time: '2026-11-30 12:00:00' }],
      next: null,
    })
    vi.spyOn(catalog, 'readFrame').mockResolvedValue({
      id: 99,
      device: 'live:M1',
      phase: 'A-B',
      time: '2026-11-30 12:00:00',
      samples: Array(4000).fill(0) as number[],
      periodNs: 10,
      reported: 'SHORT',
      reportedDistance: 100,
    })
    const prediction = vi.spyOn(catalog, 'examplePrediction')
    const { wrapper, chooseStep } = await setup('/analysis/workbench?device=live:M1&frame=99')
    expect(wrapper.get('.aw-wave').text()).toContain('模型服务待接入')
    expect(wrapper.get('.aw-pending-model').text()).toContain('线上模型服务待接入')
    expect(wrapper.get('.aw-wave-facts').text()).toContain('39.99')
    expect(wrapper.get('.aw-record-overview').text()).toContain('幅值分布')
    await chooseStep(1)
    await wrapper.findAll('.aw-peak-inputs input')[0]!.setValue(60)
    await wrapper.findAll('.aw-peak-inputs input')[1]!.setValue(50)
    await chooseStep(2)
    await wrapper.findAll('.aw-distance-controls input')[1]!.setValue(160)
    expect(wrapper.get('.aw-distance-result').text()).toContain('必须位于发射峰 A 之后')
    const save = wrapper.findAll('button').find((button) => button.text() === '保存测距记录')!
    expect(save.attributes('disabled')).toBeDefined()
    await chooseStep(1)
    await wrapper.findAll('.aw-peak-inputs input')[1]!.setValue(260)
    await chooseStep(2)
    expect(wrapper.get('.aw-manual-value').text()).toBe('160.00 m')
    await chooseStep(0)
    expect(wrapper.get('.aw-measurement-brief').text()).toContain('160.00 m')
    expect(prediction).not.toHaveBeenCalled()
  })
})
