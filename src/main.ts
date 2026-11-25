import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import './assets/app.css'
import router from './router'

// 先安装共享状态和路由，再将平台根组件挂载到页面。
const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
app.use(router)

app.mount('#app')
