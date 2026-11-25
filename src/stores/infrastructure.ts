import { ref, shallowRef } from 'vue'
import { acceptHMRUpdate, defineStore } from 'pinia'
import type { ManagedDevice, ManagedLine } from '../domain/infrastructure/types'
import {
  cloneDevice,
  cloneLine,
  defaultOfflineThresholdSeconds,
  formatAge,
  hasCoordinate,
  parseOfflineThreshold,
} from '../domain/infrastructure/helpers'
import { fetchInfrastructure, putDevice, putLine } from '../services/infrastructure-api'
import {
  fetchDashboardDevices,
  fetchDashboardMap,
  type DashboardDevice,
  type DashboardMapPoint,
} from '../services/telemetry-api'
import { backendConnected } from '../services/connection'
import { routeLengthMetres } from '../domain/infrastructure/line-length'
import { isRequestCancelled } from '../services/http'

interface Activity {
  at: string | null
  age: number | null
  checkedAt: number
}

export const useInfrastructureStore = defineStore('infrastructure', () => {
  const lines = ref<ManagedLine[]>([])
  const devices = ref<ManagedDevice[]>([])
  const loading = ref(false)
  const initialized = ref(false)
  const saving = ref(false)
  const errorMessage = ref('')
  const runtimeDevices = shallowRef<DashboardDevice[]>([])
  const locationPoints = shallowRef<DashboardMapPoint[]>([])
  const waveActivity = new Map<string, Activity>()
  const locationActivity = new Map<string, Activity>()
  let initializePromise: Promise<void> | undefined
  let inventoryAt = 0
  let inventoryRevision = 0

  // 用最新设备档案刷新线路节点，同时保留节点顺序并重算长度。
  function syncLineDevices() {
    const byId = new Map(devices.value.map((device) => [device.id, device]))
    lines.value.forEach((line) => {
      line.devices = line.devices
        .filter((item) => byId.has(item.id) && byId.get(item.id)?.lineId === line.id)
        .map((item) => ({ ...cloneDevice(byId.get(item.id)!), sequence: item.sequence }))
      line.lengthM = routeLengthMetres(line.devices)
    })
  }

  // 设备改绑或更换类别后，移除指向失效目标的定位关系。
  function repairLocatorLinks() {
    const byId = new Map(devices.value.map((device) => [device.id, device]))
    devices.value.forEach((device) => {
      if (!device.linkedLocatorId) return
      const target = byId.get(device.linkedLocatorId)
      if (
        !target ||
        target.id === device.id ||
        target.category === 'monitor' ||
        !device.lineId ||
        target.lineId !== device.lineId
      )
        device.linkedLocatorId = ''
    })
  }

  // 按设备类别选择波形或定位来源，将查询以来的时间补入上报间隔。
  function activity(device: ManagedDevice) {
    const sources =
      device.category === 'locator'
        ? [locationActivity.get(device.id)]
        : device.category === 'monitor'
          ? [waveActivity.get(device.id)]
          : [waveActivity.get(device.id), locationActivity.get(device.id)]
    const now = Date.now()
    return sources
      .filter((item): item is Activity => Boolean(item))
      .map((item) => ({
        ...item,
        age:
          item.age == null ? null : item.age + Math.max(0, Math.floor((now - item.checkedAt) / 1000)),
      }))
      .sort((a, b) => (a.age ?? Infinity) - (b.age ?? Infinity))[0]
  }

  function applyActivity() {
    devices.value.forEach((device) => {
      const current = activity(device)
      if (!current) return
      const threshold =
        parseOfflineThreshold(device.network.offlineThresholdSeconds) ?? defaultOfflineThresholdSeconds
      device.state = current.age !== null && current.age <= threshold ? 'online' : 'offline'
      device.lastSeen = formatAge(current.age, current.at ?? '暂无上报')
    })
    syncLineDevices()
  }

  function lastActivityAt(deviceId: string) {
    const device = devices.value.find((item) => item.id === deviceId)
    return device ? (activity(device)?.at ?? '') : ''
  }

  // 分别缓存波形活动和定位活动，两类上报可以独立刷新在线状态。
  function applyRuntimeStatus(items: DashboardDevice[]) {
    runtimeDevices.value = items
    items.forEach((item) =>
      waveActivity.set(item.imei, {
        at: item.last_wave_time,
        age: item.age_seconds ?? null,
        checkedAt: Date.now(),
      }),
    )
    applyActivity()
  }

  function applyLocationCoordinates(items: DashboardMapPoint[]) {
    const byId = new Map(devices.value.map((device) => [device.id, device]))
    items.forEach((item) => {
      const device = byId.get(item.imei)
      if (device && hasCoordinate([item.lng, item.lat])) device.coordinate = [item.lng, item.lat]
    })
  }

  function applyLocationStatus(items: DashboardMapPoint[]) {
    locationPoints.value = items
    items.forEach((item) => {
      locationActivity.set(item.imei, {
        at: item.updated_at,
        age: item.age_seconds,
        checkedAt: Date.now(),
      })
    })
    applyLocationCoordinates(items)
    applyActivity()
  }

  // 共享在途的初始化请求，并用版本号防止较早的快照覆盖已保存的修改。
  async function initialize(signal?: AbortSignal) {
    if (initializePromise) return initializePromise
    const revision = ++inventoryRevision
    loading.value = true
    initializePromise = (async () => {
      try {
        const snapshot = await fetchInfrastructure(signal)
        signal?.throwIfAborted()
        if (revision !== inventoryRevision) return
        devices.value = snapshot.devices.map(cloneDevice)
        lines.value = snapshot.lines.map(cloneLine)
        applyLocationCoordinates(locationPoints.value)
        applyActivity()
        initialized.value = true
        inventoryAt = Date.now()
        errorMessage.value = ''
      } catch (error) {
        if (!isRequestCancelled(error))
          errorMessage.value = error instanceof Error ? error.message : '基础资料加载失败'
        throw error
      } finally {
        loading.value = false
        initializePromise = undefined
      }
    })()
    return initializePromise
  }

  // 定期补读档案，波形与定位各自应用成功结果，单个接口失败仍保留另一侧数据。
  async function refreshRuntime(signal: AbortSignal) {
    if (!initialized.value || (!saving.value && Date.now() - inventoryAt >= 30000))
      await initialize(signal)
    const results = await Promise.allSettled([
      fetchDashboardDevices(signal),
      fetchDashboardMap(signal),
    ])
    signal.throwIfAborted()
    if (results[0].status === 'fulfilled') applyRuntimeStatus(results[0].value)
    if (results[1].status === 'fulfilled') applyLocationStatus(results[1].value)
    if (results.every((result) => result.status === 'rejected')) applyActivity()
    const failure = results.find((result) => result.status === 'rejected')
    if (failure?.status === 'rejected') throw failure.reason
  }

  async function reloadAfterSave() {
    try {
      // 等待保存前的旧读取退出，再发起一次可应用的新快照请求。
      if (initializePromise) await initializePromise.catch(() => undefined)
      await initialize()
    } catch {
      // 本地已应用保存结果，资料刷新失败时由后续轮询补齐。
    }
  }

  // 线路保存后同步节点归属，处理被移出线路的设备及线路改号。
  async function saveLine(line: ManagedLine, previousId?: string) {
    if (lines.value.some((item) => item.id === line.id && item.id !== previousId))
      throw new Error('线路编号已存在')
    saving.value = true
    inventoryRevision += 1
    try {
      const saved = cloneLine(await putLine(cloneLine(line), previousId))
      const targetId = previousId ?? line.id
      const old = lines.value.find((item) => item.id === targetId)
      const retained = new Set(saved.devices.map((item) => item.id))
      old?.devices.forEach((item) => {
        if (!retained.has(item.id)) {
          const device = devices.value.find((device) => device.id === item.id)
          if (device?.lineId === targetId) device.lineId = ''
        }
      })
      const index = lines.value.findIndex((item) => item.id === targetId)
      if (index >= 0) lines.value.splice(index, 1, saved)
      else lines.value.push(saved)
      devices.value.forEach((device) => {
        if (device.lineId === targetId) device.lineId = saved.id
      })
      saved.devices.forEach((item) => {
        const device = { ...cloneDevice(item), lineId: saved.id }
        const deviceIndex = devices.value.findIndex((current) => current.id === device.id)
        if (deviceIndex >= 0) devices.value.splice(deviceIndex, 1, device)
        else devices.value.push(device)
      })
      repairLocatorLinks()
      syncLineDevices()
      await reloadAfterSave()
    } finally {
      saving.value = false
    }
  }

  // 设备保存后同步引用旧编号的定位关系，以及新旧线路中的节点顺序。
  async function saveDevice(device: ManagedDevice, previousId?: string) {
    if (devices.value.some((item) => item.id === device.id && item.id !== previousId))
      throw new Error('设备编号已存在')
    saving.value = true
    inventoryRevision += 1
    try {
      const saved = cloneDevice(await putDevice(cloneDevice(device), previousId))
      const targetId = previousId ?? device.id
      const index = devices.value.findIndex((item) => item.id === targetId)
      if (index >= 0) devices.value.splice(index, 1, saved)
      else devices.value.push(saved)
      devices.value.forEach((item) => {
        if (item.linkedLocatorId === targetId) item.linkedLocatorId = saved.id
      })
      lines.value.forEach((line) => {
        line.devices = line.devices
          .filter((item) => item.id !== targetId || saved.lineId === line.id)
          .map((item) => (item.id === targetId ? { ...saved, sequence: item.sequence } : item))
        if (
          saved.category !== 'monitor' &&
          line.id === saved.lineId &&
          !line.devices.some((item) => item.id === saved.id)
        ) {
          line.devices.push({
            ...saved,
            sequence: Math.max(0, ...line.devices.map((item) => item.sequence)) + 1,
          })
        }
      })
      repairLocatorLinks()
      applyActivity()
      await reloadAfterSave()
    } finally {
      saving.value = false
    }
  }

  return {
    devices,
    lines,
    loading,
    initialized,
    saving,
    backendConnected,
    errorMessage,
    runtimeDevices,
    locationPoints,
    initialize,
    refreshRuntime,
    applyRuntimeStatus,
    applyLocationStatus,
    lastActivityAt,
    saveDevice,
    saveLine,
  }
})

if (import.meta.hot)
  import.meta.hot.accept(acceptHMRUpdate(useInfrastructureStore, import.meta.hot))
