import type { RouteRecordRaw } from 'vue-router'

// 共用平台布局，默认进入综合总览，各业务页面在首次访问对应子路由时加载。
export const platformRoutes: RouteRecordRaw[] = [
  {
    path: '/',
    component: () => import('../../layouts/PlatformLayout.vue'),
    redirect: '/overview/comprehensive',
    children: [
      {
        path: 'overview/comprehensive',
        name: 'comprehensive-overview',
        component: () => import('../../views/overview/ComprehensiveOverview.vue'),
      },
      {
        path: 'overview/operation',
        name: 'operation-situation',
        component: () => import('../../views/overview/OperationSituation.vue'),
      },
      // 合并后的旧地址仅用于兼容收藏和历史链接，设备/线路参数继续传给监测页。
      {
        path: 'overview/lines',
        name: 'line-situation',
        redirect: (to) => ({ path: '/monitoring/lines', query: to.query, hash: to.hash }),
      },
      {
        path: 'overview/devices',
        name: 'device-situation',
        redirect: (to) => ({ path: '/monitoring/devices', query: to.query, hash: to.hash }),
      },
      {
        path: 'overview/alarms',
        name: 'realtime-alarm',
        component: () => import('../../views/overview/RealtimeAlarm.vue'),
      },
      {
        path: 'monitoring/lines',
        name: 'line-monitor',
        component: () => import('../../views/monitoring/LineMonitor.vue'),
      },
      {
        path: 'monitoring/devices',
        name: 'device-monitor',
        component: () => import('../../views/monitoring/DeviceMonitor.vue'),
      },
      {
        path: 'monitoring/waves',
        name: 'wave-monitor',
        component: () => import('../../views/monitoring/WaveMonitor.vue'),
      },
      {
        path: 'fault-map/monitor',
        name: 'map-monitor',
        component: () => import('../../views/fault-map/MapMonitor.vue'),
      },
      // 地图功能合并后保留历史地址，图层旧入口直接展开地图上的设置面板。
      {
        path: 'fault-map/distribution',
        name: 'fault-distribution',
        redirect: (to) => ({ path: '/fault-map/monitor', query: to.query, hash: to.hash }),
      },
      {
        path: 'fault-map/location',
        name: 'realtime-location',
        redirect: (to) => ({ path: '/fault-map/monitor', query: to.query, hash: to.hash }),
      },
      {
        path: 'fault-map/topology',
        name: 'line-topology',
        component: () => import('../../views/fault-map/LineTopology.vue'),
      },
      {
        path: 'fault-map/layers',
        name: 'map-layers',
        redirect: (to) => ({
          path: '/fault-map/monitor',
          query: { ...to.query, settings: 'layers' },
          hash: to.hash,
        }),
      },
      {
        path: 'analysis/workbench',
        name: 'analysis-workbench',
        component: () => import('../../views/analysis/AnalysisWorkbench.vue'),
      },
      // 历史解析入口保留设备与帧号，并切到工作台内相应的操作步骤。
      {
        path: 'analysis/waves',
        name: 'wave-analysis',
        redirect: (to) => ({
          path: '/analysis/workbench',
          query: { ...to.query, step: 'model' },
          hash: to.hash,
        }),
      },
      {
        path: 'analysis/ranging',
        name: 'ranging-analysis',
        redirect: (to) => ({
          path: '/analysis/workbench',
          query: { ...to.query, step: 'peaks' },
          hash: to.hash,
        }),
      },
      {
        path: 'analysis/diagnosis',
        name: 'fault-diagnosis',
        redirect: (to) => ({
          path: '/analysis/workbench',
          query: { ...to.query, step: 'conclusion' },
          hash: to.hash,
        }),
      },
      {
        path: 'analysis/comparison',
        name: 'comparison-analysis',
        component: () => import('../../views/analysis/ComparisonAnalysis.vue'),
      },
      {
        path: 'analysis/records',
        name: 'analysis-records',
        component: () => import('../../views/analysis/AnalysisRecords.vue'),
      },
      {
        path: 'warnings/realtime',
        name: 'realtime-warning',
        component: () => import('../../views/warnings/RealtimeWarning.vue'),
      },
      {
        path: 'warnings/faults',
        name: 'fault-alarm',
        component: () => import('../../views/warnings/FaultAlarm.vue'),
      },
      {
        path: 'warnings/handling',
        name: 'alarm-handling',
        component: () => import('../../views/warnings/AlarmHandling.vue'),
      },
      {
        path: 'warnings/rules',
        name: 'warning-rules',
        component: () => import('../../views/warnings/WarningRules.vue'),
      },
      {
        path: 'warnings/notifications',
        name: 'notification-config',
        component: () => import('../../views/warnings/NotificationConfig.vue'),
      },
      {
        path: 'reports/operation',
        name: 'operation-report',
        component: () => import('../../views/reports/OperationReport.vue'),
      },
      {
        path: 'reports/faults',
        name: 'fault-report',
        component: () => import('../../views/reports/FaultReport.vue'),
      },
      {
        path: 'reports/devices',
        name: 'device-report',
        component: () => import('../../views/reports/DeviceReport.vue'),
      },
      {
        path: 'reports/trends',
        name: 'trend-analysis',
        component: () => import('../../views/reports/TrendAnalysis.vue'),
      },
      {
        path: 'reports/export',
        name: 'report-export',
        component: () => import('../../views/reports/ReportExport.vue'),
      },
      {
        path: 'settings/users',
        name: 'user-management',
        component: () => import('../../views/settings/UserManagement.vue'),
      },
      {
        path: 'settings/roles',
        name: 'role-permissions',
        component: () => import('../../views/settings/RolePermissions.vue'),
      },
      {
        path: 'settings/lines',
        name: 'line-management',
        component: () => import('../../views/settings/LineManagement.vue'),
      },
      {
        path: 'settings/devices',
        name: 'device-config',
        component: () => import('../../views/settings/DeviceConfig.vue'),
      },
      {
        path: 'settings/logs',
        name: 'system-log',
        component: () => import('../../views/settings/SystemLog.vue'),
      },
    ],
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/overview/comprehensive',
  },
]
