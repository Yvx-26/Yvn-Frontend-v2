// 共享指标卡的展示数据，页面可分别指定数值单位、图标和状态色。
export interface Metric {
  id: string
  label: string
  value: string
  suffix: string
  icon: string
  tone: 'primary' | 'success' | 'warning' | 'danger'
}
