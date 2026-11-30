<script setup lang="ts">
import { computed } from 'vue'
import type { LineMonitorLineView } from '../types'

const props = defineProps<{
  view: LineMonitorLineView
  lastUpdate: string
}>()

// 概况与地图共用线路状态，单独统计需要关注的定位节点。
const abnormalCount = computed(
  () => props.view.line.devices.filter((node) => node.state !== 'online').length,
)
const typeLabels = { submarine: '海底电缆', land: '陆地电缆', hybrid: '混合电缆' }
</script>

<template>
  <section class="line-monitor-panel line-monitor-detail-panel">
    <header class="line-monitor-panel-header">
      <div>
        <strong>线路概况</strong>
        <span>{{ view.line.id }}</span>
      </div>
      <span
        class="line-monitor-detail-state"
        :class="`is-${view.status}`"
        :title="view.statusDetail"
      >
        {{ view.statusLabel }}
      </span>
    </header>

    <div class="line-monitor-detail" aria-live="polite">
      <div class="line-monitor-detail-title">
        <svg aria-hidden="true"><use href="#icon-line-status" /></svg>
        <strong class="asset-label">{{ view.line.name }}</strong>
      </div>

      <dl class="line-monitor-detail-grid">
        <div>
          <dt>线路类型</dt>
          <dd>{{ typeLabels[view.line.type] }}</dd>
        </div>
        <div>
          <dt>线路长度</dt>
          <dd :title="view.line.lengthM ? `${view.line.lengthM} m` : '--'">
            {{ view.line.lengthM ? `${view.line.lengthM} m` : '--' }}
          </dd>
        </div>
        <div>
          <dt>定位节点</dt>
          <dd>{{ view.line.devices.length }} 个</dd>
        </div>
        <div>
          <dt>在线节点</dt>
          <dd>{{ view.onlineCount }} / {{ view.line.devices.length }}</dd>
        </div>
        <div>
          <dt>最新数据</dt>
          <dd :title="lastUpdate">{{ lastUpdate || '--' }}</dd>
        </div>
        <div>
          <dt>异常节点</dt>
          <dd>{{ abnormalCount }} 项</dd>
        </div>
      </dl>
    </div>
  </section>
</template>
