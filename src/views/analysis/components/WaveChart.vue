<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import type { AnalysisWave, PlotMarker, WaveViewport } from '@/domain/analysis/measurement'
const props = defineProps<{
  wave: AnalysisWave
  reference?: AnalysisWave
  offset?: number
  referenceOffset?: number
  domain: [number, number]
  bounds?: [number, number]
  viewport?: WaveViewport | null
  markers?: PlotMarker[]
  pickable?: boolean
  secondary?: boolean
  aligned?: boolean
  compact?: boolean
  interactive?: boolean
  viewReset?: number
  seriesLabel?: string
  referenceLabel?: string
}>()
const emit = defineEmits<{
  pick: [number]
  'view-change': [boolean]
  'update:viewport': [WaveViewport]
  reset: []
}>()
const el = ref<SVGSVGElement>()
const width = ref(600)
const height = ref(props.compact ? 152 : 236)
const bottom = computed(() => height.value - 35)
const left = 36
let resize: ResizeObserver | undefined
const clipId = `analysis-wave-${useId()}`
const customX = ref<[number, number] | null>(null)
const customAmplitude = ref<[number, number]>([-128, 127])
// 工作台保留独立视窗；双帧对比由父组件提供共享视窗与两帧的联合边界。
const visibleDomain = computed(() =>
  props.viewport !== undefined
    ? (props.viewport?.x ?? props.domain)
    : (customX.value ?? props.domain),
)
const amplitude = computed<[number, number]>(() =>
  props.viewport !== undefined ? (props.viewport?.y ?? [-128, 127]) : customAmplitude.value,
)
const limits = computed<[number, number]>(
  () =>
    props.bounds ?? [
      -(props.offset ?? 0),
      Math.max(0, props.wave.samples.length - 1) - (props.offset ?? 0),
    ],
)
const fullSpan = computed(() => Math.max(1, limits.value[1] - limits.value[0]))
const xSpan = computed(() => Math.max(1, visibleDomain.value[1] - visibleDomain.value[0]))
const factors = [1, 1.25, 1.6, 2, 2.5, 3.2, 4, 5, 6.4, 8, 10, 12.8, 16, 20, 25.6, 32, 40, 51.2, 64]
const xFactor = computed(() => fullSpan.value / xSpan.value)
const yFactor = computed(() => 255 / (amplitude.value[1] - amplitude.value[0]))
const dragging = ref(false)
let drag: { id: number; clientX: number; start: number; unitsPerPixel: number } | undefined
let suppressClick = false
let pendingPick: ReturnType<typeof setTimeout> | undefined
let wheelAxis = 'x'
let wheelDelta = 0
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max))
const tickText = (value: number) => Number(value.toFixed(2)).toString()

// 流程切换不改视窗；更换记录或显式选择局部、全帧、模型点位时重置两轴。
watch(
  () => [props.wave, props.viewReset],
  () => {
    customX.value = null
    customAmplitude.value = [-128, 127]
    drag = undefined
    dragging.value = false
    suppressClick = false
    wheelDelta = 0
    clearTimeout(pendingPick)
    emit('view-change', false)
  },
)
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
  el.value?.addEventListener('wheel', wheel, { passive: false })
})
onBeforeUnmount(() => {
  resize?.disconnect()
  el.value?.removeEventListener('wheel', wheel)
  clearTimeout(pendingPick)
})
const right = computed(() => width.value - 14)
const x = (point: number) =>
  left + ((point - visibleDomain.value[0]) * (right.value - left)) / xSpan.value
const y = (v: number) =>
  25 + ((amplitude.value[1] - v) / (amplitude.value[1] - amplitude.value[0])) * (bottom.value - 25)
const amplitudeTicks = computed(() => {
  const [lo, hi] = amplitude.value
  const step = [1, 2, 5, 10, 20, 50].find((s) => s >= (hi - lo) / 5) ?? 50
  const values: number[] = []
  for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) values.push(t)
  return values
})
const ticks = computed(() => {
  const [lo, hi] = visibleDomain.value,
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
    first = Math.max(0, Math.floor(visibleDomain.value[0] + offset)),
    last = Math.min(samples.length - 1, Math.ceil(visibleDomain.value[1] + offset))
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
    .filter((m) => m.point >= visibleDomain.value[0] && m.point <= visibleDomain.value[1])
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
// 缩放、平移和人工取点均以实际绘图区换算，点击轴标或图外区域不会写入游标。
function position(e: MouseEvent) {
  const rect = el.value?.getBoundingClientRect()
  if (!rect?.width || !rect.height) return null
  const px = ((e.clientX - rect.left) * width.value) / rect.width
  const py = ((e.clientY - rect.top) * height.value) / rect.height
  if (px < left || px > right.value || py < 25 || py > bottom.value) return null
  return { rx: (px - left) / (right.value - left), ry: (py - 25) / (bottom.value - 25) }
}
function pick(e: MouseEvent) {
  if (suppressClick) {
    suppressClick = false
    return
  }
  if (!props.pickable) return
  const p = position(e)
  if (!p) return
  const point = Math.round(visibleDomain.value[0] + xSpan.value * p.rx + (props.offset ?? 0))
  if (point < 0 || point >= props.wave.samples.length) return
  clearTimeout(pendingPick)
  if (!props.interactive) emit('pick', point)
  // 为双击复位留出短暂判别时间，避免连续点击直接写入两个取峰游标。
  else if (e.detail < 2) pendingPick = setTimeout(() => emit('pick', point), 220)
}

function setViewport(xRange: [number, number], yRange: [number, number]) {
  customX.value = xRange
  customAmplitude.value = yRange
  emit('update:viewport', { x: xRange, y: yRange })
}
function pan(start: number, span = xSpan.value) {
  const lo = clamp(start, limits.value[0], limits.value[1] - span)
  setViewport([lo, lo + span], amplitude.value)
}
// 与行波监测一致：按鼠标锚点缩放单轴，滚轮小增量累积后再切换倍率。
function zoom(axis: 'x' | 'y', direction: number, anchor = 0.5) {
  if (!props.interactive || props.wave.samples.length < 2) return
  const current = axis === 'x' ? xFactor.value : yFactor.value
  const levels = axis === 'x' ? factors : factors.filter((f) => f <= 32)
  const factor =
    direction > 0
      ? levels.find((f) => f > current + 0.0001)
      : [...levels].reverse().find((f) => f < current - 0.0001)
  if (factor == null) return
  if (axis === 'x') {
    const span = Math.max(1, fullSpan.value / factor)
    pan(visibleDomain.value[0] + (xSpan.value - span) * anchor, span)
  } else {
    const span = 255 / factor
    const lo = clamp(amplitude.value[0] + (255 / current - span) * anchor, -128, 127 - span)
    setViewport(visibleDomain.value, [lo, lo + span])
  }
  emit('view-change', true)
}
function wheel(e: WheelEvent) {
  if (!props.interactive || props.wave.samples.length < 2) return
  const p = position(e)
  const amount = e.deltaY || (e.shiftKey ? e.deltaX : 0)
  if (!p || !amount) return
  e.preventDefault()
  const axis = e.shiftKey ? 'y' : 'x'
  const delta = amount * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? height.value : 1)
  if (axis !== wheelAxis || Math.sign(delta) !== Math.sign(wheelDelta)) wheelDelta = 0
  wheelAxis = axis
  wheelDelta += delta
  if (Math.abs(wheelDelta) < 40) return
  zoom(axis, wheelDelta < 0 ? 1 : -1, axis === 'x' ? p.rx : 1 - p.ry)
  wheelDelta = 0
}
function beginDrag(e: PointerEvent) {
  suppressClick = false
  if (!props.interactive || e.button !== 0 || xSpan.value >= fullSpan.value || !position(e)) return
  const rect = el.value?.getBoundingClientRect()
  if (!rect?.width) return
  drag = {
    id: e.pointerId,
    clientX: e.clientX,
    start: visibleDomain.value[0],
    unitsPerPixel: (xSpan.value * width.value) / ((right.value - left) * rect.width),
  }
  el.value?.setPointerCapture?.(e.pointerId)
}
function moveDrag(e: PointerEvent) {
  if (!drag || drag.id !== e.pointerId) return
  const delta = e.clientX - drag.clientX
  if (!dragging.value && Math.abs(delta) < 4) return
  dragging.value = true
  suppressClick = true
  clearTimeout(pendingPick)
  pan(drag.start - delta * drag.unitsPerPixel)
  emit('view-change', true)
}
function endDrag(e: PointerEvent) {
  if (drag?.id !== e.pointerId) return
  drag = undefined
  dragging.value = false
}
function reset() {
  if (!props.interactive) return
  clearTimeout(pendingPick)
  setViewport([...limits.value], [-128, 127])
  wheelDelta = 0
  emit('view-change', false)
  emit('reset')
}
</script>
<template>
  <div class="an-scope">
    <div class="an-plot-head">
      <span>幅值 / ADC 码值</span
      ><span class="an-legend" :class="{ reference: secondary }"
        >{{ seriesLabel ? seriesLabel + ' ' : '' }}#{{ wave.id }} · {{ wave.phase }}</span
      ><span v-if="reference" class="an-legend reference"
        >{{ referenceLabel ? referenceLabel + ' ' : '' }}#{{ reference.id }} ·
        {{ reference.phase }}</span
      >
    </div>
    <div v-if="interactive" class="an-zoom-toolbar">
      <span class="an-visible-range"
        >采样点 {{ tickText(visibleDomain[0]) }}–{{ tickText(visibleDomain[1]) }}</span
      >
      <div
        v-for="axis in ['x', 'y'] as const"
        :key="axis"
        class="an-zoom-axis"
        role="group"
        :aria-label="axis === 'x' ? '横轴缩放' : '纵轴缩放'"
      >
        <span
          >{{ axis === 'x' ? '横轴' : '纵轴' }}
          {{ tickText(axis === 'x' ? xFactor : yFactor) }}×</span
        >
        <button
          type="button"
          :aria-label="axis === 'x' ? '缩小横轴' : '缩小纵轴'"
          :disabled="wave.samples.length < 2 || (axis === 'x' ? xFactor : yFactor) <= 1"
          @click="zoom(axis, -1)"
        >
          −
        </button>
        <button
          type="button"
          :aria-label="axis === 'x' ? '放大横轴' : '放大纵轴'"
          :disabled="
            wave.samples.length < 2 || (axis === 'x' ? xFactor >= 64 || xSpan <= 1 : yFactor >= 32)
          "
          @click="zoom(axis, 1)"
        >
          +
        </button>
      </div>
      <button type="button" aria-label="重置波形缩放" @click="reset">复位</button>
    </div>
    <svg
      ref="el"
      :viewBox="'0 0 ' + width + ' ' + height"
      role="img"
      :aria-label="'记录 ' + wave.id + ' 的采样波形'"
      :class="{
        'an-pickable': pickable,
        'an-compact-plot': compact,
        'an-interactive': interactive,
        'an-dragging': dragging,
      }"
      :data-x-min="visibleDomain[0]"
      :data-x-max="visibleDomain[1]"
      :data-y-min="amplitude[0]"
      :data-y-max="amplitude[1]"
      :title="interactive ? '滚轮缩放横轴，Shift＋滚轮缩放纵轴，横向拖动查看，双击复位' : undefined"
      @click="pick"
      @dblclick="reset"
      @pointerdown="beginDrag"
      @pointermove="moveDrag"
      @pointerup="endDrag"
      @pointercancel="endDrag"
      @lostpointercapture="endDrag"
    >
      <defs>
        <clipPath :id="clipId">
          <rect :x="left" y="25" :width="right - left" :height="bottom - 25" />
        </clipPath>
      </defs>
      <g v-for="v in amplitudeTicks" :key="v">
        <line :x1="left" :x2="right" :y1="y(v)" :y2="y(v)" :class="{ 'an-zero': v === 0 }" />
        <text :x="left - 5" :y="y(v) + 4" text-anchor="end">{{ v }}</text>
      </g>
      <g v-for="t in ticks" :key="t">
        <line :x1="x(t)" :x2="x(t)" y1="25" :y2="bottom" />
        <text :x="x(t)" :y="bottom + 15" :text-anchor="t === visibleDomain[1] ? 'end' : 'middle'">
          {{ t }}
        </text>
      </g>
      <g :clip-path="`url(#${clipId})`">
        <polyline :points="primary" :class="{ secondary }" />
        <polyline v-if="comparison" :points="comparison" class="secondary" />
      </g>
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
        <circle :cx="m.px" :cy="m.py" r="3.5" :fill="m.color" :clip-path="`url(#${clipId})`" />
        <rect :x="m.px - 8" :y="m.tagY - 6" width="16" height="14" rx="3" :fill="m.color" />
        <text :x="m.px" :y="m.tagY + 5" text-anchor="middle" class="an-pin">{{ m.label }}</text>
      </g>
      <text :x="right" :y="height - 2" text-anchor="end">
        {{ aligned ? '相对发射位置 / 点' : '采样点' }}
      </text>
    </svg>
    <p v-if="interactive" class="an-zoom-hint">
      滚轮缩放横轴 · Shift＋滚轮缩放纵轴 · 拖动平移 · 双击复位
    </p>
  </div>
</template>
