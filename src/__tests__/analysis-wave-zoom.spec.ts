import { afterEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import WavePanel from '../views/analysis/components/WavePanel.vue'
import {
  defaultCursors,
  type AnalysisWave,
  type WaveSnapshot,
} from '../domain/analysis/measurement'

enableAutoUnmount(afterEach)
afterEach(() => vi.useRealTimers())

const wave: AnalysisWave = {
  id: 1,
  device: 'live:test',
  phase: 'A-B',
  time: '2026-11-30 12:00:00',
  samples: Array.from({ length: 4000 }, (_, i) => i % 128),
  periodNs: 10,
  reported: 'NORMAL',
  reportedDistance: null,
}
const snapshot = (): WaveSnapshot => ({ wave, cursors: defaultCursors(wave), prediction: null })

function setup() {
  const wrapper = mount(WavePanel, {
    props: { entry: snapshot(), title: '当前波形', manual: true },
  })
  const svg = wrapper.get('svg')
  vi.spyOn(svg.element, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 600, 236))
  const range = () => ({
    lo: Number(svg.attributes('data-x-min')),
    hi: Number(svg.attributes('data-x-max')),
    yLo: Number(svg.attributes('data-y-min')),
    yHi: Number(svg.attributes('data-y-max')),
  })
  const wheel = async (options: WheelEventInit = {}) => {
    const event = new WheelEvent('wheel', {
      clientX: 173.5,
      clientY: 113,
      deltaY: -120,
      cancelable: true,
      ...options,
    })
    svg.element.dispatchEvent(event)
    await nextTick()
    return event
  }
  return { wrapper, svg, range, wheel }
}

describe('解析波形缩放', () => {
  it('滚轮以鼠标为锚点缩放横轴，Shift 滚轮仅改变纵轴，视窗不越过整帧', async () => {
    const { wrapper, svg, range, wheel } = setup()
    const initial = range()
    const anchor = initial.lo + (initial.hi - initial.lo) * 0.25
    expect((await wheel()).defaultPrevented).toBe(true)
    const zoomed = range()
    expect(zoomed.hi - zoomed.lo).toBeLessThan(initial.hi - initial.lo)
    expect(zoomed.lo + (zoomed.hi - zoomed.lo) * 0.25).toBeCloseTo(anchor)
    expect(zoomed.yLo).toBe(initial.yLo)
    expect(zoomed.yHi).toBe(initial.yHi)
    expect(wrapper.get('.an-segments button').attributes('aria-pressed')).toBe('false')
    await wheel({ shiftKey: true, deltaY: 0, deltaX: -120 })
    expect(range().lo).toBe(zoomed.lo)
    expect(range().hi).toBe(zoomed.hi)
    expect(range().yHi - range().yLo).toBeLessThan(initial.yHi - initial.yLo)
    expect(svg.find('clipPath').exists()).toBe(true)
    for (let i = 0; i < 25; i++) await wheel({ deltaY: 120 })
    expect(range().lo).toBe(0)
    expect(range().hi).toBe(3999)
    expect((await wheel({ clientX: 10 })).defaultPrevented).toBe(false)
  })

  it('拖动平移不误选峰，缩放后的点击按真实点号取峰，双击只复位', async () => {
    vi.useFakeTimers()
    const { wrapper, svg, range, wheel } = setup()
    await wheel()
    const before = range()
    svg.element.dispatchEvent(
      new PointerEvent('pointerdown', { pointerId: 1, button: 0, clientX: 300, clientY: 100 }),
    )
    svg.element.dispatchEvent(
      new PointerEvent('pointermove', { pointerId: 1, clientX: 200, clientY: 100 }),
    )
    svg.element.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1 }))
    await nextTick()
    expect(range().lo).toBeGreaterThan(before.lo)
    expect(range().hi - range().lo).toBeCloseTo(before.hi - before.lo)
    svg.element.dispatchEvent(new MouseEvent('click', { clientX: 200, clientY: 100, detail: 1 }))
    await vi.advanceTimersByTimeAsync(230)
    expect(wrapper.emitted('pick')).toBeUndefined()
    const expected = Math.round(range().lo + ((range().hi - range().lo) * (200 - 36)) / 550)
    svg.element.dispatchEvent(new MouseEvent('click', { clientX: 200, clientY: 100, detail: 1 }))
    await vi.advanceTimersByTimeAsync(230)
    expect(wrapper.emitted('pick')).toEqual([[expected]])
    svg.element.dispatchEvent(new MouseEvent('click', { clientX: 220, clientY: 100, detail: 1 }))
    svg.element.dispatchEvent(new MouseEvent('click', { clientX: 220, clientY: 100, detail: 2 }))
    await svg.trigger('dblclick', { clientX: 220, clientY: 100 })
    await vi.advanceTimersByTimeAsync(230)
    expect(wrapper.emitted('pick')).toEqual([[expected]])
    expect(range()).toEqual({ lo: 0, hi: 3999, yLo: -128, yHi: 127 })
  })

  it('预设按钮可退出自定义缩放，同一记录取峰保持视野，换帧重置视野', async () => {
    const { wrapper, range, wheel } = setup()
    await wheel()
    await wheel({ shiftKey: true })
    const zoomed = range()
    const entry = snapshot()
    entry.cursors.b = 800
    await wrapper.setProps({ entry })
    expect(range()).toEqual(zoomed)
    await wrapper.get('.an-segments button').trigger('click')
    expect(range()).toEqual({ lo: 0, hi: 850, yLo: -128, yHi: 127 })
    await wheel()
    await wrapper.setProps({
      entry: { ...snapshot(), wave: { ...wave, id: 2, samples: Array(100).fill(0) as number[] } },
    })
    expect(range()).toEqual({ lo: 0, hi: 99, yLo: -128, yHi: 127 })
  })
})
