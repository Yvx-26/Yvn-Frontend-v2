<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  origin,
  type ComparisonOptions,
  type WaveSnapshot,
  type WaveViewport,
} from '@/domain/analysis/measurement'
import { waveformStatistics } from '@/utils/waveform'
import WaveChart from './WaveChart.vue'
const props = defineProps<{
  main: WaveSnapshot
  reference: WaveSnapshot
  options: ComparisonOptions
  workspace?: boolean
  viewReset?: number
}>()
const emit = defineEmits<{ 'view-change': [boolean]; reset: [] }>()
const viewport = ref<WaveViewport | null>(null)
// 叠加和分图共享横轴及 ADC 量程，切换展示方式后仍能按同一尺度比较。
const aligned = computed(
  () =>
    props.options.align === 'tx' && origin(props.main) != null && origin(props.reference) != null,
)
const offsets = computed(() =>
  aligned.value ? ([origin(props.main)!, origin(props.reference)!] as const) : ([0, 0] as const),
)
const bounds = computed<[number, number]>(() => {
  const [a, b] = offsets.value
  const first = Math.floor(Math.min(-a, -b)),
    last = Math.ceil(
      Math.max(props.main.wave.samples.length - 1 - a, props.reference.wave.samples.length - 1 - b),
    )
  return [first, last]
})
const domain = computed<[number, number]>(() =>
  props.options.full
    ? bounds.value
    : [Math.max(bounds.value[0], -40), Math.min(bounds.value[1], 650)],
)
// 两图共用横纵视窗，操作任意一张都保持同尺度；切换布局继续使用当前放大范围。
function updateViewport(value: WaveViewport) {
  viewport.value = value
  emit('view-change', true)
}
function resetViewport() {
  emit('view-change', false)
  emit('reset')
}
// 更换任一记录、对齐基准或预设范围时清除旧视窗，避免沿用上一对记录的坐标。
watch(
  [() => props.main.wave, () => props.reference.wave, domain, () => props.viewReset],
  () => {
    viewport.value = null
    emit('view-change', false)
  },
  { immediate: true },
)
const stats = computed(() => {
  const a = waveformStatistics(props.main.wave.samples),
    b = waveformStatistics(props.reference.wave.samples)
  return [
    { label: '最高幅值', a: a.max, b: b.max },
    { label: '最低幅值', a: a.min, b: b.min },
    { label: '峰峰值', a: a.max - a.min, b: b.max - b.min },
  ]
})
</script>
<template>
  <div class="an-comparison-plots" :class="{ 'ac-plots': workspace }">
    <!-- 工作区共享图表高度与两帧坐标尺度；归档回看继续使用原有表格展示。 -->
    <div class="an-comparison-charts" :class="{ 'is-split': options.layout === 'split' }">
      <WaveChart
        v-if="options.layout === 'overlay'"
        :wave="main.wave"
        :reference="reference.wave"
        :offset="offsets[0]"
        :reference-offset="offsets[1]"
        :domain="domain"
        :bounds="bounds"
        :viewport="viewport"
        :view-reset="viewReset"
        interactive
        :aligned="aligned"
        series-label="当前"
        reference-label="参考"
        @update:viewport="updateViewport"
        @reset="resetViewport"
      />
      <template v-else
        ><WaveChart
          :wave="main.wave"
          :offset="offsets[0]"
          :domain="domain"
          :bounds="bounds"
          :viewport="viewport"
          :view-reset="viewReset"
          interactive
          :aligned="aligned"
          series-label="当前"
          :compact="!workspace"
          @update:viewport="updateViewport"
          @reset="resetViewport" /><WaveChart
          :wave="reference.wave"
          :offset="offsets[1]"
          :domain="domain"
          :bounds="bounds"
          :viewport="viewport"
          :view-reset="viewReset"
          interactive
          :aligned="aligned"
          secondary
          series-label="参考"
          :compact="!workspace"
          @update:viewport="updateViewport"
          @reset="resetViewport"
      /></template>
    </div>
    <div v-if="!workspace && main.wave.phase !== reference.wave.phase" class="an-notice an-warn">
      相别不同 · 当前 {{ main.wave.phase }} / 参考 {{ reference.wave.phase }}
    </div>
    <section v-if="workspace" class="ac-statistics" aria-label="全帧幅值差异 / ADC 码值">
      <div v-for="s in stats" :key="s.label" class="ac-stat-card">
        <div class="ac-stat-title">
          <strong>{{ s.label }}</strong
          ><small>整帧 · ADC</small>
        </div>
        <dl>
          <div>
            <dt>当前</dt>
            <dd class="ac-current-value">{{ s.a }}</dd>
          </div>
          <div>
            <dt>参考</dt>
            <dd class="ac-reference-value">{{ s.b }}</dd>
          </div>
          <div>
            <dt>当前 − 参考</dt>
            <dd>{{ s.a > s.b ? '+' : '' }}{{ s.a - s.b }}</dd>
          </div>
        </dl>
      </div>
    </section>
    <div v-else class="an-table-wrap">
      <table>
        <caption>
          全帧幅值差异
        </caption>
        <thead>
          <tr>
            <th>指标 / ADC 码值</th>
            <th>当前 #{{ main.wave.id }}</th>
            <th>参考 #{{ reference.wave.id }}</th>
            <th>当前 − 参考</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="s in stats" :key="s.label">
            <td>{{ s.label }}</td>
            <td>{{ s.a }}</td>
            <td>{{ s.b }}</td>
            <td>{{ s.a > s.b ? '+' : '' }}{{ s.a - s.b }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
