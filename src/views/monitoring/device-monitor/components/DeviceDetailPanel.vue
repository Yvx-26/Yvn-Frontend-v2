<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import { deviceStateLabels } from '../../../../domain/infrastructure/helpers'
import type { ManagedDevice } from '../../../../domain/infrastructure/types'
import type { DeviceDetailTab, DeviceMonitorRuntime } from '../types'

defineProps<{
  device: ManagedDevice
  runtime: DeviceMonitorRuntime
  lineName: string
  relationText: string
  lastSeenText: string
}>()

// 事件页读取设备最近的采集结果，配置页展示同一设备的网络与采集参数。
const activeTab = ref<DeviceDetailTab>('events')

const categoryLabels = {
  monitor: '监测设备',
  locator: '定位设备',
  integrated: '一体化终端',
}

const uploadModeLabels = {
  'complete-batch': '完整波形帧',
  sequential: '分片拼帧',
}
</script>

<template>
  <aside class="device-monitor-detail-panel">
    <header>
      <div>
        <strong>设备详情</strong>
        <span class="asset-identifier">{{ device.id }}</span>
      </div>
      <em class="device-monitor-list-state" :class="`is-${device.state}`">{{
        deviceStateLabels[device.state]
      }}</em>
    </header>

    <section class="device-monitor-detail-source">
      <div>
        <i class="device-monitor-state-dot" :class="`is-${device.state}`"></i>
        <strong class="asset-label" :title="device.name">{{ device.name }}</strong>
        <em>{{ categoryLabels[device.category] }}</em>
      </div>
      <small class="asset-label" :title="`${lineName} · ${device.position}`"
        >{{ lineName }} · {{ device.position || '未配置位置' }}</small
      >
      <small :title="relationText">{{ relationText }}</small>
      <RouterLink
        v-if="device.category !== 'locator'"
        :to="{ name: 'wave-monitor', query: { device: device.id } }"
        >查看波形</RouterLink
      >
    </section>

    <section class="device-monitor-detail-metrics" aria-label="设备实时指标">
      <div>
        <span>通信延迟</span>
        <strong>{{ device.latencyMs ?? '--' }} <small>ms</small></strong>
      </div>
      <div>
        <span>信号强度</span>
        <strong>{{ device.signalDbm ?? '--' }} <small>dBm</small></strong>
      </div>
      <div>
        <span>最后上报</span>
        <strong>{{ lastSeenText }}</strong>
      </div>
      <div>
        <span>最新波形帧</span>
        <strong :title="runtime.frameError || runtime.frameId">
          {{
            device.category === 'locator'
              ? '不适用'
              : runtime.frameValid === null
                ? '暂无数据'
                : runtime.frameValid === false
                  ? '校验失败'
                  : `${runtime.pointCount} / 4000 点`
          }}
        </strong>
      </div>
    </section>

    <div class="device-monitor-detail-tabs">
      <button
        type="button"
        :class="{ 'is-active': activeTab === 'events' }"
        :aria-pressed="activeTab === 'events'"
        @click="activeTab = 'events'"
      >
        实时事件
      </button>
      <button
        type="button"
        :class="{ 'is-active': activeTab === 'config' }"
        :aria-pressed="activeTab === 'config'"
        @click="activeTab = 'config'"
      >
        配置参数
      </button>
    </div>

    <div v-if="activeTab === 'events'" class="device-monitor-event-list">
      <p v-if="runtime.events.length === 0" class="device-monitor-empty-events" role="status">
        暂无设备事件
      </p>
      <article v-for="event in runtime.events" :key="event.id" :class="`is-${event.level}`">
        <i></i>
        <div>
          <strong>{{ event.title }}</strong>
          <p>{{ event.description }}</p>
        </div>
        <time>{{ event.time }}</time>
      </article>
    </div>

    <div v-else class="device-monitor-config-list">
      <div>
        <span>设备编号</span><strong class="asset-identifier">{{ device.id }}</strong>
      </div>
      <div>
        <span>设备类型</span><strong>{{ categoryLabels[device.category] }}</strong>
      </div>
      <div>
        <span>固件版本</span><strong>{{ device.firmwareVersion || '--' }}</strong>
      </div>
      <div>
        <span>通信协议</span><strong>{{ device.network.protocol }}</strong>
      </div>
      <div>
        <span>设备 IP</span><strong>{{ device.network.ipAddress || '--' }}</strong>
      </div>
      <div>
        <span>心跳周期</span><strong>{{ device.network.heartbeatSeconds }} 秒</strong>
      </div>
      <template v-if="device.acquisition">
        <div>
          <span>每帧采样点数</span><strong>{{ device.acquisition.batchSize }} 点</strong>
        </div>
        <div>
          <span>上传方式</span>
          <strong>{{ uploadModeLabels[device.acquisition.uploadMode] }}</strong>
        </div>
        <div>
          <span>采样率</span><strong>{{ device.acquisition.sampleRate || '--' }}</strong>
        </div>
      </template>
    </div>
  </aside>
</template>
