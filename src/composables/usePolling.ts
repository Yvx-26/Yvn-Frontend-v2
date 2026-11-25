import { onBeforeUnmount, onMounted, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { isRequestCancelled } from '../services/http'

export function usePolling(
  task: (signal: AbortSignal) => Promise<void>,
  intervalMs = 10000,
  enabled: MaybeRefOrGetter<boolean> = true,
) {
  const error = ref('')
  const refreshing = ref(false)
  let timer: ReturnType<typeof setTimeout> | undefined
  let controller: AbortController | undefined
  let revision = 0
  let mounted = false
  let disposed = false

  // 取消在途请求并推进版本号，让较早返回的请求失去更新状态的资格。
  function stop() {
    revision += 1
    clearTimeout(timer)
    timer = undefined
    controller?.abort()
    controller = undefined
    refreshing.value = false
  }

  // 本次请求结束后才安排下一次轮询，手动强制刷新也共用取消逻辑。
  async function refresh(force = false) {
    if (disposed || (!toValue(enabled) && !force)) return
    stop()
    const requestRevision = revision
    const currentController = new AbortController()
    controller = currentController
    refreshing.value = true
    try {
      await task(currentController.signal)
      if (requestRevision === revision && !currentController.signal.aborted) error.value = ''
    } catch (cause) {
      if (requestRevision === revision && !isRequestCancelled(cause)) {
        error.value = cause instanceof Error ? cause.message : '数据刷新失败'
      }
    } finally {
      if (requestRevision === revision && !disposed) {
        controller = undefined
        refreshing.value = false
        if (toValue(enabled)) timer = setTimeout(() => void refresh(), intervalMs)
      }
    }
  }

  // 随启停开关和组件生命周期启动或清理定时器及请求。
  watch(
    () => toValue(enabled),
    (active) => {
      stop()
      if (active && mounted) void refresh()
    },
  )
  onMounted(() => {
    mounted = true
    if (toValue(enabled)) void refresh()
  })
  onBeforeUnmount(() => {
    disposed = true
    stop()
  })
  return { refresh, error, refreshing }
}
