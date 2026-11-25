import type { MonitoringFrame } from './types'

// 缓存随应用保留，让总览重新挂载时可以先显示上一次收到的帧。
export const overviewRuntimeCache: { latestBatch?: MonitoringFrame } = {}
