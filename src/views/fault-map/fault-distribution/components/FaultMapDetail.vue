<script setup lang="ts">
import type { MapSelection } from '../../../../domain/map/types'

// 根据选中对象的 kind 显示故障信息或定位节点详情，点击操作交回父页。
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
        <strong>{{ selection.kind === 'fault' ? '故障定位详情' : '定位设备详情' }}</strong>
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
          path: '/analysis/waves',
          query: {
            device: selection.fault.waveform.device,
            frame: selection.fault.waveform.frameId,
          },
        }"
      >
        查看波形 · #{{ selection.fault.waveform.frameId }}
      </RouterLink>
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
    </div>
  </aside>
</template>
