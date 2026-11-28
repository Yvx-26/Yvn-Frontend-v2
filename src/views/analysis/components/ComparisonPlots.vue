<script setup lang="ts">
import { computed } from 'vue'
import { origin, type ComparisonOptions, type WaveSnapshot } from '@/domain/analysis/measurement'
import { waveformStatistics } from '@/utils/waveform'
import WaveChart from './WaveChart.vue'
const props = defineProps<{
  main: WaveSnapshot
  reference: WaveSnapshot
  options: ComparisonOptions
}>()
// 叠加和分图共享横轴及 ADC 量程，切换展示方式后仍能按同一尺度比较。
const aligned = computed(
  () =>
    props.options.align === 'tx' && origin(props.main) != null && origin(props.reference) != null,
)
const offsets = computed(() =>
  aligned.value ? ([origin(props.main)!, origin(props.reference)!] as const) : ([0, 0] as const),
)
const domain = computed<[number, number]>(() => {
  const [a, b] = offsets.value
  const first = Math.floor(Math.min(-a, -b)),
    last = Math.ceil(
      Math.max(props.main.wave.samples.length - 1 - a, props.reference.wave.samples.length - 1 - b),
    )
  return props.options.full ? [first, last] : [Math.max(first, -40), Math.min(last, 650)]
})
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
  <WaveChart
    v-if="options.layout === 'overlay'"
    :wave="main.wave"
    :reference="reference.wave"
    :offset="offsets[0]"
    :reference-offset="offsets[1]"
    :domain="domain"
    :aligned="aligned"
  />
  <template v-else
    ><WaveChart
      :wave="main.wave"
      :offset="offsets[0]"
      :domain="domain"
      :aligned="aligned"
      compact /><WaveChart
      :wave="reference.wave"
      :offset="offsets[1]"
      :domain="domain"
      :aligned="aligned"
      secondary
      compact
  /></template>
  <div v-if="main.wave.phase !== reference.wave.phase" class="an-notice an-warn">
    相别不同 · 当前 {{ main.wave.phase }} / 参考 {{ reference.wave.phase }}
  </div>
  <div class="an-table-wrap">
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
</template>
