<script setup lang="ts">
import type { LineEvent } from '../types'

// 只展示当前线路携带的事件，切换线路后列表随之更新。
defineProps<{
  events: LineEvent[]
}>()
</script>

<template>
  <section class="line-monitor-panel line-monitor-event-panel">
    <header class="line-monitor-panel-header">
      <div>
        <strong>线路当前异常</strong>
        <span>当前设备状态</span>
      </div>
      <span>{{ events.length }} 项</span>
    </header>

    <div class="line-monitor-event-list">
      <p v-if="events.length === 0" class="line-monitor-detail-empty">当前线路暂无设备状态异常</p>
      <article v-for="event in events" :key="event.id">
        <i :class="`is-${event.level}`" aria-hidden="true"></i>
        <div>
          <strong>{{ event.title }}</strong>
          <span>{{ event.detail }}</span>
        </div>
        <time>{{ event.time }}</time>
      </article>
    </div>
  </section>
</template>
