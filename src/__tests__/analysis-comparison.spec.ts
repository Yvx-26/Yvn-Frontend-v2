import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { createPinia } from 'pinia'
import { createMemoryHistory } from 'vue-router'
import { createAppRouter } from '../router'
import { useAnalysisStore } from '../stores/analysis'
import * as catalog from '../services/analysis-catalog'
import ComparisonAnalysis from '../views/analysis/ComparisonAnalysis.vue'
import ComparisonPlots from '../views/analysis/components/ComparisonPlots.vue'
import WaveChart from '../views/analysis/components/WaveChart.vue'

enableAutoUnmount(afterEach)
beforeEach(() => {
  localStorage.clear()
  vi.spyOn(catalog, 'deviceIds').mockResolvedValue([])
})
afterEach(() => vi.restoreAllMocks())

async function setup() {
  const pinia = createPinia()
  const store = useAnalysisStore(pinia)
  await store.selectDevice('v5:A')
  await store.selectFrame(6753)
  const router = createAppRouter(createMemoryHistory())
  await router.push('/analysis/comparison')
  const wrapper = mount(ComparisonAnalysis, { global: { plugins: [pinia, router] } })
  await vi.waitFor(() => expect(store.second).not.toBeNull())
  await flushPromises()
  const click = async (text: string) => {
    await wrapper
      .findAll('button')
      .find((button) => button.text() === text)!
      .trigger('click')
    await flushPromises()
  }
  return { store, wrapper, click }
}

describe('对比分析', () => {
  it('叠加图按鼠标锚点缩放，分图联动两轴与平移，切换布局保留视窗', async () => {
    const { store, wrapper, click } = await setup()
    const samples = [...store.main!.wave.samples]
    const plot = (index = 0) => {
      const svg = wrapper.findAll('.an-comparison-charts svg')[index]!
      vi.spyOn(svg.element, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 600, 236))
      return svg
    }
    const ranges = () =>
      wrapper.findAll('.an-comparison-charts svg').map((svg) => ({
        x: [Number(svg.attributes('data-x-min')), Number(svg.attributes('data-x-max'))],
        y: [Number(svg.attributes('data-y-min')), Number(svg.attributes('data-y-max'))],
      }))
    const wheel = async (index = 0, shiftKey = false) => {
      const event = new WheelEvent('wheel', {
        clientX: 173.5,
        clientY: 113,
        deltaY: -120,
        cancelable: true,
        shiftKey,
      })
      plot(index).element.dispatchEvent(event)
      await nextTick()
      expect(event.defaultPrevented).toBe(true)
    }
    const before = ranges()[0]!
    const traces = plot()
      .findAll('polyline')
      .map((line) => line.attributes('points'))
    await wheel()
    const zoomed = ranges()[0]!
    expect(zoomed.x[1]! - zoomed.x[0]!).toBeLessThan(before.x[1]! - before.x[0]!)
    expect(zoomed.x[0]! + (zoomed.x[1]! - zoomed.x[0]!) * 0.25).toBeCloseTo(162.5)
    expect(
      plot()
        .findAll('polyline')
        .map((line) => line.attributes('points')),
    ).not.toEqual(traces)
    expect(
      wrapper
        .findAll('button')
        .find((b) => b.text() === '局部')!
        .attributes('aria-pressed'),
    ).toBe('false')
    await click('分图')
    expect(ranges()).toEqual([zoomed, zoomed])
    await wheel(1, true)
    const yZoomed = ranges()[0]!
    expect(ranges()[1]).toEqual(yZoomed)
    expect(yZoomed.x).toEqual(zoomed.x)
    expect(yZoomed.y[1]! - yZoomed.y[0]!).toBeLessThan(255)
    const svg = plot(1)
    svg.element.dispatchEvent(
      new PointerEvent('pointerdown', { pointerId: 1, button: 0, clientX: 300, clientY: 100 }),
    )
    svg.element.dispatchEvent(
      new PointerEvent('pointermove', { pointerId: 1, clientX: 200, clientY: 100 }),
    )
    svg.element.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1 }))
    await nextTick()
    expect(ranges()[0]!.x[0]).toBeGreaterThan(yZoomed.x[0]!)
    expect(ranges()[0]).toEqual(ranges()[1])
    const panned = ranges()[0]!
    await click('叠加')
    expect(ranges()).toEqual([panned])
    await click('局部')
    expect(ranges()).toEqual([{ x: [0, 650], y: [-128, 127] }])
    await wheel()
    await click('局部')
    expect(ranges()).toEqual([{ x: [0, 650], y: [-128, 127] }])
    await wheel()
    await plot().trigger('dblclick', { clientX: 220, clientY: 100 })
    expect(ranges()).toEqual([{ x: [0, 3999], y: [-128, 127] }])
    expect(store.main!.wave.samples).toEqual(samples)
  })

  it('对齐后的缩放边界覆盖两条波形，换参考帧和对齐方式后重置旧视窗', async () => {
    const { store, wrapper, click } = await setup()
    store.main!.cursors.a = 60
    store.second!.cursors.a = 90
    store.main!.wave.samples = store.main!.wave.samples.slice(0, 1000)
    await nextTick()
    await click('发射点对齐')
    const range = () => {
      const svg = wrapper.get('.an-comparison-charts svg')
      return [Number(svg.attributes('data-x-min')), Number(svg.attributes('data-x-max'))]
    }
    const zoom = async () => {
      await wrapper.get('[aria-label="放大横轴"]').trigger('click')
    }
    await zoom()
    await click('全波形')
    expect(range()).toEqual([-90, 3909])
    await zoom()
    expect(range()[1]! - range()[0]!).toBeLessThan(3999)
    await wrapper.get('[aria-label="重置波形缩放"]').trigger('click')
    expect(range()).toEqual([-90, 3909])
    await zoom()
    await click('采样点对齐')
    expect(range()).toEqual([0, 3999])
    await zoom()
    await wrapper.get('.ac-reference-selector select').setValue(2509)
    await vi.waitFor(() => expect(store.second?.wave.id).toBe(2509))
    await flushPromises()
    expect(range()).toEqual([0, 3999])
    expect(
      wrapper
        .findAll('button')
        .find((b) => b.text() === '全波形')!
        .attributes('aria-pressed'),
    ).toBe('true')
    await zoom()
    await click('模型与设备')
    await click('双帧波形')
    expect(range()).toEqual([0, 3999])
    expect(
      wrapper
        .findAll('button')
        .find((b) => b.text() === '全波形')!
        .attributes('aria-pressed'),
    ).toBe('true')
  })

  it('同栏选择双帧，切换布局和模式保留选帧，并按各自的发射基准对齐后保存', async () => {
    const prediction = vi.spyOn(catalog, 'examplePrediction')
    const read = vi.spyOn(catalog, 'readFrame')
    const { store, wrapper, click } = await setup()
    expect(wrapper.findAll('.an-source select')).toHaveLength(3)
    expect(wrapper.findAll('.ac-surface select')).toHaveLength(0)
    expect(store.referenceId).toBe(8245)
    await wrapper.get('.ac-reference-selector select').setValue(2509)
    await vi.waitFor(() => expect(store.second?.wave.id).toBe(2509))
    await flushPromises()
    const reads = read.mock.calls.length
    const samples = [...store.main!.wave.samples]
    const align = () => wrapper.findAll('button').find((button) => button.text() === '发射点对齐')!
    expect(align().attributes('disabled')).toBeDefined()
    store.main!.cursors.a = 60
    store.second!.cursors.a = 90
    await flushPromises()
    await click('分图')
    await click('发射点对齐')
    let charts = wrapper.findAllComponents(WaveChart)
    expect(charts).toHaveLength(2)
    expect(charts.map((chart) => chart.props('offset'))).toEqual([60, 90])
    expect(charts[0]!.props('domain')).toEqual(charts[1]!.props('domain'))
    expect(charts.every((chart) => !chart.props('compact'))).toBe(true)
    await click('全波形')
    expect(wrapper.findAllComponents(WaveChart)[0]!.props('domain')).toEqual([-90, 3939])
    await click('叠加')
    charts = wrapper.findAllComponents(WaveChart)
    expect(charts).toHaveLength(1)
    expect(charts[0]!.props('referenceOffset')).toBe(90)
    expect(wrapper.findAll('.ac-stat-card')).toHaveLength(3)
    await click('模型与设备')
    expect(wrapper.findAll('.an-source select')).toHaveLength(2)
    expect(wrapper.get('.ac-device-view').text()).toContain('设备原始上报')
    await click('双帧波形')
    expect(wrapper.get('.ac-reference-selector select').element).toHaveProperty('value', '2509')
    await click('保存对比记录')
    expect(store.records[0]?.kind).toBe('双帧对比')
    expect(store.records[0]?.main.wave.id).toBe(6753)
    expect(store.records[0]?.reference?.wave.id).toBe(2509)
    expect(store.records[0]?.options).toMatchObject({ layout: 'overlay', align: 'tx', full: true })
    expect(store.main!.wave.samples).toEqual(samples)
    expect(read).toHaveBeenCalledTimes(reads)
    expect(prediction).not.toHaveBeenCalled()
  })

  it('归档对比保留分图与整帧统计表，不使用工作区专用布局', async () => {
    const { store } = await setup()
    store.options.layout = 'split'
    const wrapper = mount(ComparisonPlots, {
      props: { main: store.main!, reference: store.second!, options: store.options },
    })
    expect(wrapper.classes()).not.toContain('ac-plots')
    expect(wrapper.findAll('tbody tr')).toHaveLength(3)
    expect(wrapper.findAllComponents(WaveChart)).toHaveLength(2)
    expect(wrapper.findAllComponents(WaveChart).every((chart) => chart.props('compact'))).toBe(true)
  })
})
