<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  landmarkReadings,
  markers,
  numberText,
  type WaveSnapshot,
} from '@/domain/analysis/measurement'
import WaveChart from './WaveChart.vue'
const props = defineProps<{
  entry: WaveSnapshot
  manual?: boolean
  showCursors?: boolean
  title: string
}>()
const emit = defineEmits<{ pick: [number] }>()
const full = ref(false)
watch(
  () => props.entry.wave,
  () => {
    full.value = false
  },
)
// 局部窗口覆盖已确认的模型点与人工游标，切换全波形后保持原始点号。
const pins = computed(() =>
  markers(
    props.entry.prediction,
    props.manual || props.showCursors ? props.entry.cursors : undefined,
    props.entry.wave.samples.length,
  ),
)
const domain = computed<[number, number]>(() => [
  0,
  full.value
    ? props.entry.wave.samples.length - 1
    : Math.min(
        props.entry.wave.samples.length - 1,
        Math.max(650, ...pins.value.map((m) => Math.ceil((m.point + 20) / 50) * 50)),
      ),
])
</script>
<template>
  <section class="an-panel">
    <header class="an-head">
      <h3>{{ title }}</h3>
      <div class="an-segments">
        <button :aria-pressed="!full" @click="full = false">局部</button
        ><button :aria-pressed="full" @click="full = true">全波形</button>
      </div>
    </header>
    <WaveChart
      :wave="entry.wave"
      :domain="domain"
      :markers="pins"
      :pickable="manual"
      @pick="emit('pick', $event)"
    />
    <slot name="controls" />
    <div v-if="entry.prediction" class="an-points">
      <div v-for="m in landmarkReadings(entry.prediction)" :key="m.key">
        <span><i :style="{ background: m.color }"></i>{{ m.name }}</span
        ><strong>{{ numberText(m.point) }}</strong
        ><small>{{ m.point == null ? '无确认点位' : '采样点' }}</small>
      </div>
    </div>
    <slot />
  </section>
</template>
