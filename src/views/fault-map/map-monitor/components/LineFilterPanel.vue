<script setup lang="ts">
import type { CableLine } from '../../../../domain/map/types'
import { cableLineStyles } from '../../../../domain/map/lines'

defineProps<{
  lines: CableLine[]
  selectedLineId: string
  demo: boolean
}>()

// 将选中的线路对象传给父页，让地图焦点和状态详情同步切换。
const emit = defineEmits<{
  select: [line: CableLine]
  'toggle-demo': []
}>()
</script>

<template>
  <section class="fault-line-panel" aria-label="电缆线路筛选">
    <header>
      <div><strong>电缆线路</strong><span>按定位设备顺序绘制</span></div>
      <span>{{ lines.length }} 条</span>
    </header>

    <div class="fault-line-list">
      <button
        v-for="line in lines"
        :key="line.id"
        type="button"
        class="fault-line-item"
        :class="{ 'is-active': selectedLineId === line.id }"
        :aria-pressed="selectedLineId === line.id"
        @click="emit('select', line)"
      >
        <i :style="{ color: cableLineStyles[line.status].color }" aria-hidden="true"></i>
        <span class="fault-line-copy">
          <strong class="asset-truncate" :title="line.name">{{ line.name }}</strong>
          <small :title="line.statusDetail">{{ line.statusDetail }}</small>
        </span>
        <span class="fault-line-status" :style="{ color: cableLineStyles[line.status].color }">{{
          line.statusLabel
        }}</span>
      </button>
    </div>
    <slot></slot>
    <button
      type="button"
      class="fault-demo-toggle"
      :aria-pressed="demo"
      @click="emit('toggle-demo')"
    >
      {{ demo ? '返回实时线路' : '故障演示' }}
    </button>
  </section>
</template>
