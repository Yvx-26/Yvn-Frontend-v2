<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { AnalysisWave, PlotMarker } from '@/domain/analysis/measurement'
const props = defineProps<{
  wave: AnalysisWave
  reference?: AnalysisWave
  offset?: number
  referenceOffset?: number
  domain: [number, number]
  markers?: PlotMarker[]
  pickable?: boolean
  secondary?: boolean
  aligned?: boolean
  compact?: boolean
}>()
const emit = defineEmits<{ pick: [number] }>()
const el = ref<SVGSVGElement>()
const width = ref(600)
const height = ref(props.compact ? 152 : 236)
const bottom = computed(() => height.value - 35)
const left = 36
let resize: ResizeObserver | undefined
// 绘图区会随着工作区和下方结果栏改变高度，按实际宽高重算坐标以保持轴标与游标清晰。
function measurePlot() {
  const rect = el.value?.getBoundingClientRect()
  if (!rect?.width || !rect.height) return
  width.value = Math.round(rect.width)
  height.value = Math.round(rect.height)
}
onMounted(() => {
  measurePlot()
  if (typeof ResizeObserver !== 'undefined' && el.value) {
    resize = new ResizeObserver(measurePlot)
    resize.observe(el.value)
  }
})
onBeforeUnmount(() => resize?.disconnect())
const right = computed(() => width.value - 14)
const x = (point: number) =>
  left +
  ((point - props.domain[0]) * (right.value - left)) /
    Math.max(1, props.domain[1] - props.domain[0])
const y = (v: number) => 25 + ((127 - v) / 255) * (bottom.value - 25)
const ticks = computed(() => {
  const [lo, hi] = props.domain,
    desired = (hi - lo) / Math.max(2, Math.floor(width.value / 85))
  const step =
    [1, 2, 5, 10, 20, 50, 100, 200, 250, 500, 1000, 2000, 5000].find((s) => s >= desired) ?? 10000
  const values: number[] = []
  for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) values.push(t)
  return values
})
// 每个像素桶保留首尾与极值，缩看 4000 点时仍能看到窄反射峰。
function trace(w: AnalysisWave, offset: number) {
  const samples = w.samples,
    first = Math.max(0, Math.ceil(props.domain[0] + offset)),
    last = Math.min(samples.length - 1, Math.floor(props.domain[1] + offset))
  const stride = Math.max(1, Math.ceil((last - first + 1) / Math.max(1, right.value - left))),
    points: string[] = []
  for (let i = first; i <= last; i += stride) {
    const end = Math.min(last, i + stride - 1)
    let low = i,
      high = i
    for (let j = i + 1; j <= end; j++) {
      if (samples[j]! < samples[low]!) low = j
      if (samples[j]! > samples[high]!) high = j
    }
    for (const j of new Set([i, Math.min(low, high), Math.max(low, high), end]))
      points.push(x(j - offset).toFixed(2) + ',' + y(samples[j]!).toFixed(2))
  }
  return points.join(' ')
}
const primary = computed(() => trace(props.wave, props.offset ?? 0))
const comparison = computed(() =>
  props.reference ? trace(props.reference, props.referenceOffset ?? 0) : '',
)
// 模型标记放在上缘，人工游标放在下缘；全帧视图中相邻标记分行排列。
const pins = computed(() => {
  const lanes: number[][] = [[], []]
  return (props.markers ?? [])
    .filter((m) => m.point >= props.domain[0] && m.point <= props.domain[1])
    .sort((a, b) => a.point - b.point)
    .map((m) => {
      const px = x(m.point),
        row = lanes[m.manual ? 1 : 0]!
      let lane = row.findIndex((v) => px - v > 22)
      if (lane < 0) lane = row.length
      row[lane] = px
      return {
        ...m,
        px,
        tagY: m.manual ? bottom.value - 10 - lane * 17 : 10 + lane * 17,
        py: y(props.wave.samples[Math.round(m.point)] ?? 0),
      }
    })
})
function pick(e: MouseEvent) {
  if (!props.pickable || !el.value) return
  const rect = el.value.getBoundingClientRect(),
    px = ((e.clientX - rect.left) * width.value) / rect.width
  if (px < left || px > right.value) return
  const point = Math.round(
    props.domain[0] + ((props.domain[1] - props.domain[0]) * (px - left)) / (right.value - left),
  )
  if (point >= 0 && point < props.wave.samples.length) emit('pick', point)
}
</script>
<template>
  <div class="an-scope">
    <div class="an-plot-head">
      <span>幅值 / ADC 码值</span
      ><span class="an-legend" :class="{ reference: secondary }"
        >#{{ wave.id }} · {{ wave.phase }}</span
      ><span v-if="reference" class="an-legend reference"
        >#{{ reference.id }} · {{ reference.phase }}</span
      >
    </div>
    <svg
      ref="el"
      :viewBox="'0 0 ' + width + ' ' + height"
      role="img"
      :aria-label="'记录 ' + wave.id + ' 的采样波形'"
      :class="{ 'an-pickable': pickable, 'an-compact-plot': compact }"
      @click="pick"
    >
      <g v-for="v in [-100, -50, 0, 50, 100]" :key="v">
        <line :x1="left" :x2="right" :y1="y(v)" :y2="y(v)" :class="{ 'an-zero': v === 0 }" />
        <text :x="left - 5" :y="y(v) + 4" text-anchor="end">{{ v }}</text>
      </g>
      <g v-for="t in ticks" :key="t">
        <line :x1="x(t)" :x2="x(t)" y1="25" :y2="bottom" />
        <text :x="x(t)" :y="bottom + 15" :text-anchor="t === domain[1] ? 'end' : 'middle'">
          {{ t }}
        </text>
      </g>
      <polyline :points="primary" :class="{ secondary }" />
      <polyline v-if="comparison" :points="comparison" class="secondary" />
      <g v-for="m in pins" :key="m.label">
        <title>{{ m.name }} · {{ m.point.toFixed(2) }} 点</title>
        <line
          class="an-cursor"
          :x1="m.px"
          :x2="m.px"
          y1="24"
          :y2="bottom"
          :style="{ stroke: m.color }"
          :stroke-dasharray="m.manual ? 'none' : '4 4'"
        />
        <circle :cx="m.px" :cy="m.py" r="3.5" :fill="m.color" />
        <rect :x="m.px - 8" :y="m.tagY - 6" width="16" height="14" rx="3" :fill="m.color" />
        <text :x="m.px" :y="m.tagY + 5" text-anchor="middle" class="an-pin">{{ m.label }}</text>
      </g>
      <text :x="right" :y="height - 2" text-anchor="end">
        {{ aligned ? '相对发射位置 / 点' : '采样点' }}
      </text>
    </svg>
  </div>
</template>
