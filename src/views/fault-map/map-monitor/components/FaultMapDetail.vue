<script setup lang="ts">
import type { MapSelection } from '../../../../domain/map/types'
import { RouterLink } from 'vue-router'

// 设备展示实时坐标；故障展示事件、参考区段与原始帧入口，解析页按确切帧号打开。
defineProps<{
  selection: Exclude<MapSelection, null>
}>()

defineEmits<{
  close: []
}>()
</script>

<template>
  <aside class="fault-map-detail" aria-live="polite">
    <header>
      <div>
        <strong>{{ selection.kind === 'fault' ? '故障事件详情' : '定位设备详情' }}</strong>
        <span class="asset-label">{{ selection.line.name }}</span>
      </div>
      <button type="button" aria-label="关闭详情" @click="$emit('close')">×</button>
    </header>

    <div v-if="selection.kind === 'fault'" class="fault-map-detail-body">
      <div class="fault-detail-title">
        <div>
          <i class="is-fault"></i><strong>{{ selection.fault.title }}</strong>
        </div>
      </div>
      <dl>
        <div>
          <dt>事件编号</dt>
          <dd :title="selection.fault.id">{{ selection.fault.id }}</dd>
        </div>
        <div class="map-detail-wide">
          <dt>发生时间</dt>
          <dd :title="selection.fault.occurredAt">{{ selection.fault.occurredAt || '未提供' }}</dd>
        </div>
        <div>
          <dt>定位状态</dt>
          <dd>{{ selection.fault.locationStatus }}</dd>
        </div>
        <div class="map-detail-wide">
          <dt>故障区段</dt>
          <dd :title="selection.fault.between.join(' 至 ')">
            {{ selection.fault.between.join(' 至 ') }}
          </dd>
        </div>
        <div>
          <dt>参考设备</dt>
          <dd>{{ selection.fault.referenceDevice ?? '未提供' }}</dd>
        </div>
        <div>
          <dt>距参考设备</dt>
          <dd class="is-danger">{{ selection.fault.distanceFromDevice }}</dd>
        </div>
      </dl>
      <RouterLink
        v-if="selection.fault.waveform"
        class="fault-detail-primary"
        :to="{
          path: '/analysis/workbench',
          query: {
            device: /^(live:|v5:)/.test(selection.fault.waveform.device)
              ? selection.fault.waveform.device
              : 'live:' + selection.fault.waveform.device,
            frame: selection.fault.waveform.frameId,
          },
        }"
      >
        进入解析工作台 · #{{ selection.fault.waveform.frameId }}
      </RouterLink>
      <p v-else>该事件尚未关联上传记录，关联后可进入波形解析。</p>
    </div>

    <div v-else class="fault-map-detail-body">
      <div class="fault-detail-title">
        <div>
          <i :class="`is-${selection.device.status}`"></i
          ><strong class="asset-label">{{ selection.device.name }}</strong>
        </div>
        <span :class="`is-${selection.device.status}`">{{ selection.device.statusLabel }}</span>
      </div>
      <p>该设备是 {{ selection.line.name }} 的第 {{ selection.device.sequence }} 个线路定位点。</p>
      <dl>
        <div>
          <dt>设备编号</dt>
          <dd class="asset-identifier">{{ selection.device.id }}</dd>
        </div>
        <div>
          <dt>线路顺序</dt>
          <dd>第 {{ selection.device.sequence }} 点</dd>
        </div>
        <div>
          <dt>经度</dt>
          <dd>{{ selection.device.coordinate[0] }}</dd>
        </div>
        <div>
          <dt>纬度</dt>
          <dd>{{ selection.device.coordinate[1] }}</dd>
        </div>
        <div>
          <dt>通信延迟</dt>
          <dd>{{ selection.device.latency }}</dd>
        </div>
        <div>
          <dt>最后上传</dt>
          <dd>{{ selection.device.lastUpload }}</dd>
        </div>
      </dl>
      <div class="map-detail-links">
        <RouterLink :to="{ name: 'device-monitor', query: { device: selection.device.id } }"
          >设备监测</RouterLink
        >
        <RouterLink :to="{ name: 'line-monitor', query: { line: selection.line.id } }"
          >线路监测</RouterLink
        >
      </div>
    </div>
  </aside>
</template>
