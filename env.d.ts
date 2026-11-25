/// <reference types="vite/client" />

// 声明前端可读取的服务地址和高德 SDK 配置，让构建期检查环境变量名。
interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string
  readonly VITE_AMAP_KEY: string
  readonly VITE_AMAP_SECURITY_CODE: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
