import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { useInfrastructureStore } from '../stores/infrastructure'
import {
  fetchLatestWaveform,
  fetchDashboardDevices,
  fetchDashboardMap,
  fetchHistoryWaveform,
  fetchWaveHistory,
} from '../services/telemetry-api'
import WaveMonitor from '../views/monitoring/WaveMonitor.vue'
import DeviceMonitor from '../views/monitoring/DeviceMonitor.vue'
import LineMonitor from '../views/monitoring/LineMonitor.vue'
import DeviceConfig from '../views/settings/DeviceConfig.vue'
import LineManagement from '../views/settings/LineManagement.vue'
import { device, line } from './fixtures/infrastructure'

vi.mock('../services/telemetry-api', () => ({
  fetchLatestWaveform: vi.fn<typeof fetchLatestWaveform>(),
  fetchDashboardDevices: vi.fn<typeof fetchDashboardDevices>(),
  fetchDashboardMap: vi.fn<typeof fetchDashboardMap>(),
  fetchHistoryWaveform: vi.fn<typeof fetchHistoryWaveform>(),
  fetchWaveHistory: vi.fn<typeof fetchWaveHistory>(),
}))
enableAutoUnmount(afterEach)
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})
beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(fetchDashboardDevices).mockResolvedValue([])
  vi.mocked(fetchDashboardMap).mockResolvedValue([])
  vi.mocked(fetchWaveHistory).mockResolvedValue({ data: [], next_before_id: null })
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  vi.mocked(fetchLatestWaveform).mockResolvedValue({
    frame_id: 1,
    imei: 'M1',
    phase_pair: 'A-B',
    frame_valid: true,
    fault_type: 'NORMAL',
    samples: [],
    waveform_samples: [0, 1, 2, 3],
    points: 4096,
    waveform_points: 4,
  })
})

async function setupPage(
  component:
    | typeof WaveMonitor
    | typeof DeviceMonitor
    | typeof LineMonitor
    | typeof DeviceConfig
    | typeof LineManagement,
  seed = false,
) {
  const pinia = createPinia()
  const store = useInfrastructureStore(pinia)
  if (seed) {
    store.devices = [device(), device('D1', 'locator'), device('D2', 'locator')]
    store.lines = [
      line(
        'L1',
        store.devices.filter((item) => item.category === 'locator'),
      ),
    ]
  }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { template: '<div />' } },
      { path: '/monitoring/waves', name: 'wave-monitor', component: { template: '<div />' } },
    ],
  })
  await router.push('/')
  await router.isReady()
  const wrapper = mount(component, {
    global: {
      plugins: [pinia, router],
      stubs: { LineMonitorMap: true, DeviceLocationMap: true, LineRouteMap: true },
    },
  })
  await flushPromises()
  return { wrapper, store, router }
}

describe('empty infrastructure and monitored frames', () => {
  it('keeps the history list open and highlights the loaded frame', async () => {
    const historical = {
      frame_id: 18,
      imei: 'M1',
      phase_pair: 'A-B',
      frame_valid: true,
      fault_type: 'NORMAL',
      samples: [],
      waveform_samples: Array(4000).fill(20) as number[],
      points: 4096,
      waveform_points: 4000,
    }
    vi.mocked(fetchLatestWaveform).mockResolvedValue({ ...historical, frame_id: 19 })
    vi.mocked(fetchWaveHistory).mockResolvedValue({
      data: [
        {
          ID: 18,
          IMEI: 'M1',
          CABLE: 'A-B',
          PAYLOAD_LEN: 8192,
          CREATED_AT: null,
          frame_valid: true,
          frame_error: null,
          fault_type: 'NORMAL',
          fault_distance_m: null,
        },
      ],
      next_before_id: null,
    })
    vi.mocked(fetchHistoryWaveform).mockResolvedValue(historical)
    const { wrapper } = await setupPage(WaveMonitor, true)
    const phaseCard = wrapper.findAll('.wave-monitor-frame-stats button')[0]!
    await phaseCard.trigger('click')
    await flushPromises()
    await wrapper.get('.wave-history-list button').trigger('click')
    await flushPromises()
    expect(fetchHistoryWaveform).toHaveBeenCalledWith('M1', 18, expect.any(AbortSignal))
    expect(wrapper.text()).toContain('返回实时')
    expect(wrapper.get('.wave-history-list button.is-current').text()).toContain('#FRAME-18')
    expect(wrapper.get('.wave-monitor-zoom-range').text()).toContain('采样点 0–3999')
    await phaseCard.trigger('click')
    expect(wrapper.find('.wave-history-list').exists()).toBe(false)
    await phaseCard.trigger('click')
    expect(wrapper.get('.wave-history-list button.is-current').text()).toContain('#FRAME-18')
    await wrapper.get('[aria-label="放大纵轴"]').trigger('click')
    expect(wrapper.get('[aria-label="纵轴缩放"]').text()).toContain('纵轴 1.25×')
    expect(wrapper.get('.wave-monitor-zoom-range').text()).toContain('采样点 0–3999')

    await wrapper.get('[aria-label="放大横轴"]').trigger('click')
    const zoomedRange = wrapper.get('.wave-monitor-zoom-range').text()
    let resolveNextPhase!: (frame: typeof historical) => void
    vi.mocked(fetchLatestWaveform).mockReturnValueOnce(
      new Promise((resolve) => {
        resolveNextPhase = resolve
      }),
    )
    await wrapper.findAll('.wave-monitor-frame-stats button')[1]!.trigger('click')
    expect(wrapper.get('.wave-monitor-empty-chart').text()).toContain('正在读取当前相间波形')
    expect(wrapper.get('[aria-label="横轴缩放"]').text()).toContain('横轴 1.25×')

    resolveNextPhase({ ...historical, frame_id: 20, phase_pair: 'A-C' })
    await flushPromises()
    expect(wrapper.find('.wave-monitor-empty-chart').exists()).toBe(false)
    expect(wrapper.get('.wave-monitor-zoom-range').text()).toBe(zoomedRange)
    expect(wrapper.get('[aria-label="纵轴缩放"]').text()).toContain('纵轴 1.25×')
  })

  it('accepts recent GPS activity for an integrated device connection check', async () => {
    const { wrapper } = await setupPage(DeviceConfig, true)
    await wrapper.findAll('select')[0]!.setValue('integrated')
    vi.mocked(fetchDashboardMap).mockResolvedValue([
      {
        imei: 'M1',
        lng: 113.5,
        lat: 34.8,
        online: true,
        age_seconds: 2,
        updated_at: '2026-10-24 12:00:00',
        ts: null,
        cable_key: 'L1',
        cable_name: 'L1',
      },
    ])
    await wrapper
      .findAll('button')
      .find((button) => button.text() === '连接测试')!
      .trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('连接正常')
    await wrapper.findAll('input')[1]!.setValue('different-id')
    await flushPromises()
    expect(wrapper.text()).not.toContain('连接正常')
  })

  it('shows a successful read time, not a continuously advancing clock', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-10-24T12:00:00'))
    const { wrapper } = await setupPage(LineMonitor, true)
    const summary = wrapper.get('.line-monitor-summary')
    expect(summary.text()).toContain('12:00:00')
    await vi.advanceTimersByTimeAsync(2000)
    expect(summary.text()).toContain('12:00:00')
    expect(summary.text()).not.toContain('12:00:02')
  })

  it.each([
    ['行波监测', WaveMonitor],
    ['设备监测', DeviceMonitor],
    ['线路监测', LineMonitor],
    ['设备配置', DeviceConfig],
    ['线路管理', LineManagement],
  ] as const)('%s renders a usable empty state', async (_name, component) => {
    const { wrapper } = await setupPage(component)
    expect(wrapper.find('.module-state').exists()).toBe(true)
    expect(fetchLatestWaveform).not.toHaveBeenCalled()
  })

  it('gets a line waveform from the monitor inventory rather than positioning nodes', async () => {
    const { wrapper } = await setupPage(LineMonitor, true)
    expect(fetchLatestWaveform).toHaveBeenCalledWith('M1', null, expect.any(AbortSignal))
    expect(wrapper.find('.line-monitor-batch-panel').exists()).toBe(false)
    expect(wrapper.get('.line-monitor-device-panel').text()).toContain('M1')
    expect(wrapper.find('.line-monitor-summary [aria-label="全网线路状态"]').exists()).toBe(true)
    expect(wrapper.find('.line-monitor-list-panel [aria-label="全网线路状态"]').exists()).toBe(
      false,
    )
  })

  it('keeps the merged device table and details aligned through filters and route changes', async () => {
    const { wrapper, store, router } = await setupPage(DeviceMonitor, true)
    expect(wrapper.findAll('.device-monitor-table tbody tr')).toHaveLength(3)
    expect(wrapper.find('.device-monitor-telemetry-panel').exists()).toBe(false)
    expect(fetchLatestWaveform).toHaveBeenCalledWith('M1', null, expect.any(AbortSignal))
    const requests = vi.mocked(fetchLatestWaveform).mock.calls.length

    await router.replace({ query: { device: 'D2' } })
    await flushPromises()
    expect(wrapper.get('.device-monitor-table tr.is-selected').attributes('data-device-id')).toBe(
      'D2',
    )
    expect(wrapper.get('.device-monitor-detail-source').text()).toContain('D2')
    expect(wrapper.get('.device-monitor-detail-metrics').text()).toContain('不适用')
    expect(fetchLatestWaveform).toHaveBeenCalledTimes(requests)

    await wrapper.get('.device-monitor-filters button:nth-child(2)').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('.device-monitor-table tbody tr')).toHaveLength(1)
    expect(router.currentRoute.value.query.device).toBe('M1')
    await wrapper.get('[aria-label="搜索设备"]').setValue('missing')
    expect(wrapper.findAll('.device-monitor-table tbody tr')).toHaveLength(0)
    expect(wrapper.get('.device-monitor-list-empty').text()).toContain('未找到匹配设备')

    await router.replace({ query: { device: 'D1' } })
    await flushPromises()
    expect(wrapper.findAll('.device-monitor-table tbody tr')).toHaveLength(3)
    expect(wrapper.get('.device-monitor-detail-source').text()).toContain('D1')
    store.devices = store.devices.filter((device) => device.id !== 'D1')
    await flushPromises()
    expect(wrapper.get('.device-monitor-detail-source').text()).toContain('M1')
  })

  it.each([DeviceMonitor, LineMonitor])(
    'shows failed refreshes and recovers after retry',
    async (component) => {
      vi.useFakeTimers()
      const { wrapper } = await setupPage(component, true)
      vi.mocked(fetchLatestWaveform).mockRejectedValueOnce(new Error('读取超时'))
      await vi.advanceTimersByTimeAsync(10000)
      await flushPromises()
      expect(wrapper.get('.refresh-notice').text()).toContain('读取超时')
      expect(wrapper.text()).toContain(
        component === DeviceMonitor ? '4 / 4000 点' : 'M1 波形帧入库完成',
      )
      await wrapper.get('.refresh-notice button').trigger('click')
      await flushPromises()
      expect(wrapper.find('.refresh-notice').exists()).toBe(false)
    },
  )

  it('clears cached frame warnings when a different device is reclassified as a locator', async () => {
    vi.mocked(fetchLatestWaveform).mockResolvedValueOnce({
      frame_id: 3,
      imei: 'M1',
      frame_valid: false,
      frame_error: '帧尾不正确',
      samples: [],
      waveform_samples: [],
      points: 4096,
      waveform_points: 0,
    })
    const { wrapper, store, router } = await setupPage(DeviceMonitor, true)
    const monitor = store.devices.find((item) => item.id === 'M1')!
    monitor.state = 'online'
    await flushPromises()
    expect(wrapper.get('[data-device-id="M1"] .device-monitor-list-state').text()).toBe('异常')
    await router.replace({ query: { device: 'D1' } })
    await flushPromises()
    monitor.category = 'locator'
    await flushPromises()
    expect(wrapper.get('[data-device-id="M1"] .device-monitor-list-state').text()).toBe('在线')
    expect(wrapper.get('.device-monitor-counts .is-warning strong').text()).toBe('0')
  })

  it.each([
    [DeviceConfig, 'device-config', 'DeviceListPanel', 'DeviceEditorPanel', 'M1'],
    [LineManagement, 'line-management', 'LineListPanel', 'LineDetailPanel', 'L1'],
  ] as const)(
    'keeps the submitted configuration selected while saving',
    async (component, prefix, listName, editorName, id) => {
      const { wrapper, store } = await setupPage(component, true)
      let finish!: () => void
      const saving = new Promise<void>((resolve) => {
        finish = resolve
      })
      const save =
        component === DeviceConfig
          ? vi.spyOn(store, 'saveDevice').mockReturnValueOnce(saving)
          : vi.spyOn(store, 'saveLine').mockReturnValueOnce(saving)
      await wrapper.get(`.${prefix}-actionbar .is-primary`).trigger('click')
      expect(wrapper.get(`.${prefix}-layout`).attributes('inert')).toBeDefined()
      if (component === DeviceConfig)
        wrapper.getComponent({ name: listName }).vm.$emit('select', store.devices[1])
      else wrapper.getComponent({ name: listName }).vm.$emit('select', line('L2'))
      await flushPromises()
      expect(wrapper.getComponent({ name: editorName }).props('modelValue').id).toBe(id)
      expect(save).toHaveBeenCalledWith(expect.objectContaining({ id }), id)
      finish()
      await flushPromises()
      expect(wrapper.get(`.${prefix}-layout`).attributes('inert')).toBeUndefined()
      expect(wrapper.getComponent({ name: editorName }).props('modelValue').id).toBe(id)
      expect(wrapper.text()).toContain('配置已保存')
    },
  )

  it('shares node selection between views and follows line changes on the same route', async () => {
    const { wrapper, store, router } = await setupPage(LineMonitor, true)
    const secondNode = { ...device('D3', 'locator'), lineId: 'L2' }
    const secondMonitor = { ...device('M2'), lineId: 'L2', linkedLocatorId: 'D3' }
    store.devices.push(secondNode, secondMonitor)
    store.lines.push(line('L2', [secondNode]))

    await wrapper.get('[aria-label="线路视图"] button:nth-child(2)').trigger('click')
    await wrapper.get('[aria-label="选择节点 2"]').trigger('click')
    expect(wrapper.get('.line-monitor-device-list > button.is-active').text()).toContain('D2')
    await wrapper.get('[aria-label="线路视图"] button:first-child').trigger('click')
    expect(wrapper.getComponent({ name: 'LineMonitorMap' }).props('selectedDeviceId')).toBe('D2')

    await router.replace({ query: { line: 'L2' } })
    await flushPromises()
    expect(wrapper.get('.line-monitor-detail-title').text()).toBe('L2')
    expect(wrapper.get('.line-monitor-device-list').text()).toContain('D3')
    expect(fetchLatestWaveform).toHaveBeenLastCalledWith('M2', null, expect.any(AbortSignal))

    await router.replace({ query: { line: 'L1' } })
    await flushPromises()
    expect(wrapper.get('.line-monitor-detail-title').text()).toBe('L1')
    expect(wrapper.get('.line-monitor-device-list').text()).not.toContain('D3')

    store.lines = store.lines.filter((item) => item.id !== 'L1')
    await flushPromises()
    await router.replace({ query: {} })
    await flushPromises()
    expect(wrapper.get('.line-monitor-detail-title').text()).toBe('L2')
    expect(wrapper.getComponent({ name: 'LineMonitorMap' }).props('selectedDeviceId')).toBe('D3')
    expect(wrapper.get('.line-monitor-device-panel').text()).toContain('M2')
  })

  it('does not draw a protocol-invalid frame even if it contains 4000 samples', async () => {
    vi.mocked(fetchLatestWaveform).mockResolvedValue({
      frame_id: 3,
      imei: 'M1',
      frame_valid: false,
      frame_error: '帧尾不正确',
      samples: [],
      waveform_samples: Array(4000).fill(0),
      points: 4096,
      waveform_points: 4000,
    })
    const { wrapper } = await setupPage(WaveMonitor, true)
    expect(wrapper.get('.wave-monitor-trace').attributes('d')).toBe('')
    expect(wrapper.get('.wave-monitor-empty-chart').text()).toContain('帧尾不正确')
    expect(wrapper.text()).toContain('波形帧校验失败')
  })

  it('clears the previous waveform when the selected phase has no data', async () => {
    const { wrapper } = await setupPage(WaveMonitor, true)
    expect(wrapper.get('.wave-monitor-trace').attributes('d')).toBeTruthy()
    vi.mocked(fetchLatestWaveform).mockResolvedValue({
      frame_id: null,
      imei: 'M1',
      phase_pair: 'C-N',
      samples: [],
      waveform_samples: [],
      points: 0,
      waveform_points: 0,
    })
    await wrapper.findAll('.wave-monitor-frame-stats > button')[7]!.trigger('click')
    await flushPromises()
    expect(wrapper.get('.wave-monitor-current-phase').text()).toContain('C-N')
    expect(wrapper.get('.wave-monitor-trace').attributes('d')).toBe('')
    expect(wrapper.get('.wave-monitor-empty-chart').text()).toContain('暂无可用波形帧')
  })

  it('leaves the old playback frame behind when the selected source disappears', async () => {
    vi.mocked(fetchWaveHistory).mockResolvedValue({
      data: [
        {
          ID: 18,
          IMEI: 'M1',
          CABLE: 'A-B',
          PAYLOAD_LEN: 8192,
          CREATED_AT: null,
          frame_valid: true,
          frame_error: null,
          fault_type: 'NORMAL',
          fault_distance_m: null,
        },
      ],
      next_before_id: null,
    })
    vi.mocked(fetchHistoryWaveform).mockResolvedValue({
      frame_id: 18,
      imei: 'M1',
      phase_pair: 'A-B',
      frame_valid: true,
      samples: [],
      waveform_samples: [20, 30],
      points: 4096,
      waveform_points: 2,
    })
    const { wrapper, store } = await setupPage(WaveMonitor, true)
    store.devices.push(device('M2'))
    await wrapper.findAll('.wave-monitor-frame-stats button')[0]!.trigger('click')
    await flushPromises()
    await wrapper.get('.wave-history-list button').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('返回实时')
    vi.mocked(fetchLatestWaveform).mockClear()
    store.devices = store.devices.filter((item) => item.id !== 'M1')
    await flushPromises()
    expect(fetchLatestWaveform).toHaveBeenCalledWith('M2', null, expect.any(AbortSignal), true)
    expect(fetchHistoryWaveform).toHaveBeenCalledTimes(1)
    expect(wrapper.find('.wave-history-list').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('#FRAME-18')
  })

  it('allows creating a line draft before positioning devices exist', async () => {
    const { wrapper } = await setupPage(LineManagement)
    await wrapper.get('.module-state button').trigger('click')
    expect(wrapper.get('.line-management-form input').element).toHaveProperty('value', 'LINE-01')
    expect(
      wrapper.find('.line-management-actionbar .is-primary').attributes('disabled'),
    ).toBeUndefined()
  })
})
