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
  landmarkFocus?: boolean
  title: string
}>()
const emit = defineEmits<{ pick: [number] }>()
const full = ref(false)
const focused = ref<string | null>(null)
const customView = ref(false)
const viewReset = ref(0)
watch(
  () => props.entry.wave,
  () => {
    full.value = false
    focused.value = null
    customView.value = false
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
const domain = computed<[number, number]>(() => {
  const end = props.entry.wave.samples.length - 1
  const mark = pins.value.find((item) => item.label === focused.value)
  if (mark) {
    const start = Math.max(0, Math.min(Math.round(mark.point) - 48, end - 96))
    return [start, Math.min(end, start + 96)]
  }
  return [
    0,
    full.value
      ? end
      : Math.min(end, Math.max(650, ...pins.value.map((m) => Math.ceil((m.point + 20) / 50) * 50))),
  ]
})
// 工作台的模型点位放大与全帧切换共用同一个图，流程切换不会重置显示范围。
function setFull(value: boolean) {
  focused.value = null
  full.value = value
  customView.value = false
  viewReset.value++
}
function focusLandmark(label: string) {
  focused.value = focused.value === label ? null : label
  customView.value = false
  viewReset.value++
}
</script>
<template>
  <section class="an-panel">
    <header class="an-head">
      <h3>{{ title }}</h3>
      <div class="an-controls">
        <slot name="actions" />
        <div class="an-segments">
          <button :aria-pressed="!full && !focused && !customView" @click="setFull(false)">
            局部
          </button>
          <button :aria-pressed="full && !focused && !customView" @click="setFull(true)">
            全波形
          </button>
        </div>
      </div>
    </header>
    <WaveChart
      :wave="entry.wave"
      :domain="domain"
      :markers="pins"
      :pickable="manual"
      interactive
      :view-reset="viewReset"
      @pick="emit('pick', $event)"
      @view-change="customView = $event"
      @reset="setFull(true)"
    />
    <slot name="controls" />
    <div
      v-if="landmarkFocus && entry.prediction"
      class="an-landmark-focus"
      aria-label="放大模型点位"
    >
      <span>放大点位</span>
      <button
        v-for="m in pins.filter((pin) => !pin.manual)"
        :key="m.label"
        :aria-pressed="focused === m.label && !customView"
        @click="focusLandmark(m.label)"
      >
        <b :style="{ color: m.color }">{{ m.label }}</b
        >{{ m.name }}
      </button>
      <span v-if="!pins.some((pin) => !pin.manual)">尚无已确认的模型点位。</span>
    </div>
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
