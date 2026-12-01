<script setup lang="ts">
import { computed } from 'vue'
import { distanceText, measure, validPoint, type WaveSnapshot } from '@/domain/analysis/measurement'
import { toSignedSample, waveformStatistics } from '@/utils/waveform'

const props = defineProps<{ entry: WaveSnapshot; showMeasurement?: boolean; compact?: boolean }>()
const stats = computed(() => waveformStatistics(props.entry.wave.samples))
const manual = computed(() => measure(props.entry.cursors, props.entry.wave.samples.length))
const period = computed(() => props.entry.wave.periodNs)
const duration = computed(() =>
  period.value != null && period.value > 0 && stats.value.pointCount > 1
    ? ((stats.value.pointCount - 1) * period.value) / 1000
    : null,
)
// 用整帧原始采样统计幅值分布，缩放图形或移动游标不会改变这张概况图。
const distribution = computed(() => {
  const counts = Array<number>(16).fill(0)
  for (const raw of props.entry.wave.samples) {
    const bin = Math.max(0, Math.min(15, Math.floor((toSignedSample(raw) + 128) / 16)))
    counts[bin]!++
  }
  const peak = Math.max(1, ...counts)
  const dominant = counts.indexOf(Math.max(...counts))
  return {
    bars: counts.map((count, index) => ({
      from: index * 16 - 128,
      to: index * 16 - 113,
      count,
      height: (count / peak) * 100,
      share: stats.value.pointCount ? (count / stats.value.pointCount) * 100 : 0,
      dominant: index === dominant,
    })),
    maxShare: stats.value.pointCount ? (peak / stats.value.pointCount) * 100 : 0,
    range: dominant * 16 - 128 + '～' + (dominant * 16 - 113),
  }
})
// 未选峰时给出操作状态；有点位后再展示点差和换算结果，避免把空值当成结论。
const hasPoint = computed(() => props.entry.cursors.a != null || props.entry.cursors.b != null)
const measurementState = computed(() => {
  if (manual.value.distance != null)
    return manual.value.note.includes('外推') ? '标定范围外' : '已换算'
  if (!hasPoint.value) return '待选峰'
  return manual.value.delay == null ? '点位待确认' : '待补充参数'
})
function point(value: number | null) {
  return validPoint(value, stats.value.pointCount) ? value : value == null ? '待选' : '无效'
}
</script>

<template>
  <section
    class="an-panel aw-record-overview"
    :class="{ 'aw-overview-compact': compact }"
    aria-label="当前记录概况"
  >
    <header class="an-head">
      <h3>波形概况</h3>
      <small>整帧统计</small>
    </header>
    <div class="an-body">
      <div class="aw-overview-data">
        <dl class="aw-wave-facts">
          <div>
            <dt>采样点数</dt>
            <dd>{{ stats.pointCount }} <small>点</small></dd>
          </div>
          <div>
            <dt>采样周期</dt>
            <dd v-if="period != null">{{ period }} <small>ns</small></dd>
            <dd v-else class="aw-value-empty">未提供</dd>
          </div>
          <div>
            <dt>采样跨度</dt>
            <dd v-if="duration != null">{{ duration.toFixed(2) }} <small>μs</small></dd>
            <dd v-else class="aw-value-empty">未提供</dd>
          </div>
          <div>
            <dt>最低幅值</dt>
            <dd>{{ stats.pointCount ? stats.min : '—' }}</dd>
          </div>
          <div>
            <dt>最高幅值</dt>
            <dd>{{ stats.pointCount ? stats.max : '—' }}</dd>
          </div>
          <div>
            <dt>峰峰值</dt>
            <dd>{{ stats.max - stats.min }} <small>ADC</small></dd>
          </div>
        </dl>
        <figure class="aw-distribution">
          <figcaption>
            <span>幅值分布</span
            ><small>{{
              stats.pointCount ? '主要区间 ' + distribution.range + ' ADC' : '暂无采样'
            }}</small>
          </figcaption>
          <div
            class="aw-distribution-chart"
            role="img"
            :aria-label="'当前记录幅值分布，共 ' + stats.pointCount + ' 个采样点'"
          >
            <span class="aw-distribution-scale">{{ distribution.maxShare.toFixed(1) }}%</span>
            <div class="aw-distribution-bars" aria-hidden="true">
              <i
                v-for="bar in distribution.bars"
                :key="bar.from"
                :class="{ 'is-dominant': bar.dominant }"
                :style="{ height: bar.height + '%' }"
                :title="
                  bar.from +
                  ' 至 ' +
                  bar.to +
                  '：' +
                  bar.count +
                  ' 点，占 ' +
                  bar.share.toFixed(1) +
                  '%'
                "
              />
            </div>
            <div class="aw-distribution-axis" aria-hidden="true">
              <span>−128</span><span>0</span><span>127</span>
            </div>
          </div>
        </figure>
      </div>
      <div v-if="showMeasurement" class="aw-measurement-brief">
        <div class="aw-brief-heading">
          <strong>人工测距摘要</strong
          ><span
            class="aw-measurement-state"
            :class="{
              ready: manual.distance != null,
              warn: manual.distance != null && manual.note.includes('外推'),
            }"
            >{{ measurementState }}</span
          >
        </div>
        <dl v-if="hasPoint" class="aw-cursor-facts">
          <div>
            <dt>发射峰 A</dt>
            <dd>{{ point(entry.cursors.a) }}</dd>
          </div>
          <div>
            <dt>反射峰 B</dt>
            <dd>{{ point(entry.cursors.b) }}</dd>
          </div>
          <div>
            <dt>点差 Δn</dt>
            <dd>{{ manual.delay ?? '—' }}</dd>
          </div>
        </dl>
        <div v-else class="aw-pending-peaks">
          <span><i>A</i>发射峰待选</span><b>→</b><span><i>B</i>反射峰待选</span>
        </div>
        <div v-if="manual.distance != null" class="aw-brief-distance">
          <span
            >换算距离
            <small>{{
              entry.cursors.method === 'calibration' ? '标定公式' : '波速换算'
            }}</small></span
          ><b>{{ distanceText(manual.distance) }}</b>
        </div>
        <p v-else class="an-muted">
          {{ hasPoint ? manual.note : '在「人工选峰」步骤点击波形设置 A、B 点位。' }}
        </p>
      </div>
    </div>
  </section>
</template>
