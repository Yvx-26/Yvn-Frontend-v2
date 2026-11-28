<script setup lang="ts">
import { computed } from 'vue'
import { useInfrastructureStore } from '@/stores/infrastructure'
import { resolveCableLineState } from '@/domain/map/lines'
import type { ManagedLine } from '../../../../domain/infrastructure/types'
import LineRouteMap from './LineRouteMap.vue'

// 基础表单和路径预览共用同一线路草稿，选中地图节点会通知父页。
const line = defineModel<ManagedLine>({ required: true })

defineProps<{
  selectedDeviceId: string
}>()

const emit = defineEmits<{
  'select-device': [deviceId: string]
}>()
const infrastructure = useInfrastructureStore()
const lineStatus = computed(() => line.value ? resolveCableLineState(line.value, infrastructure.devices).status : undefined)
</script>

<template>
  <section class="line-management-detail-panel">
    <nav aria-label="线路配置区域">
      <button type="button" class="is-active">基础信息与地图路径</button>
      <button type="button" disabled title="变更记录尚未开放">变更记录（未开放）</button>
    </nav>

    <form class="line-management-form" @submit.prevent>
      <label>
        <span>线路编号 <i>*</i></span>
        <input v-model.trim="line.id" autocomplete="off" />
      </label>
      <label>
        <span>线路名称 <i>*</i></span>
        <input v-model.trim="line.name" autocomplete="off" />
      </label>
      <label>
        <span>线路类型</span>
        <select v-model="line.type">
          <option value="submarine">海底电缆</option>
          <option value="land">陆地电缆</option>
          <option value="hybrid">混合线路</option>
        </select>
      </label>
      <label>
        <span>线路长度（m）</span>
        <input
          :value="line.lengthM"
          readonly
          placeholder="待补全坐标"
          title="按节点顺序自动计算地图连线估算长度"
        />
        <small>按节点坐标自动计算的连线估算长度</small>
      </label>
      <label class="is-wide">
        <span>线路说明</span>
        <textarea v-model.trim="line.description"></textarea>
      </label>
    </form>

    <LineRouteMap :line-status="lineStatus"
      :devices="line.devices"
      :selected-device-id="selectedDeviceId"
      @select-device="emit('select-device', $event)"
    />
  </section>
</template>
