import { createRouter, createWebHistory, type RouterHistory } from 'vue-router'
import { platformRoutes } from './routes/platform'

// 默认使用浏览器历史记录，也允许调用方传入独立的路由历史。
export function createAppRouter(
  history: RouterHistory = createWebHistory(import.meta.env.BASE_URL),
) {
  return createRouter({
    history,
    routes: platformRoutes,
  })
}

const router = createAppRouter()

export default router
