<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { useAnalysisStore } from '@/stores/analysis'
import {
  detectionThreshold,
  distanceText,
  faultName,
  landmarkReadings,
  measure,
  numberText,
  rankedClasses,
  statusNames,
  type WaveSnapshot,
} from '@/domain/analysis/measurement'

const props = defineProps<{ entry: WaveSnapshot }>()
const store = useAnalysisStore()
const manual = computed(() => measure(props.entry.cursors, props.entry.wave.samples.length))
const readings = computed(() =>
  props.entry.prediction ? landmarkReadings(props.entry.prediction) : [],
)
// 结论只读取当前记录的预测与人工草稿，类别概率差使用未四舍五入的原始值。
const classReading = computed(() => {
  if (!props.entry.prediction) return '模型尚未给出故障类别，人工测距结果可先作为距离参考。'
  const [first, second] = rankedClasses(props.entry.prediction)
  if (!first || !second) return '本次预测未提供完整的分类概率。'
  const gap = (first[1] - second[1]) * 100
  if (gap === 0) return faultName(first[0]) + '与' + faultName(second[0]) + '的模型概率并列。'
  const margin = gap > 99.9 ? '超过 99.9' : gap < 0.1 ? '不足 0.1' : '约 ' + gap.toFixed(1)
  return (
    faultName(first[0]) +
    '的概率最高，与次选类别' +
    faultName(second[0]) +
    '相差' +
    margin +
    ' 个百分点。'
  )
})
</script>

<template>
  <section class="an-panel aw-decision" aria-label="研判结论">
    <header class="an-head">
      <h3>研判结论</h3>
      <span class="an-pill">{{
        entry.prediction ? statusNames[entry.prediction.status] : '待模型判断'
      }}</span>
    </header>
    <div class="aw-decision-grid">
      <div class="an-body">
        <div class="aw-decision-facts">
          <div>
            <span>模型分类</span><strong>{{ faultName(entry.prediction?.class ?? null) }}</strong>
          </div>
          <div>
            <span>设备上报</span><strong>{{ faultName(entry.wave.reported) }}</strong>
          </div>
          <div>
            <span>模型距离</span><strong>{{ distanceText(entry.prediction?.distance_m) }}</strong>
          </div>
          <div>
            <span>人工距离</span
            ><strong class="an-warn">{{ distanceText(manual.distance) }}</strong>
          </div>
        </div>
        <p>{{ classReading }}</p>
        <p
          v-if="
            entry.prediction &&
            entry.wave.reported &&
            entry.wave.reported !== entry.prediction.class
          "
          class="an-warn"
        >
          设备上报{{ faultName(entry.wave.reported) }}，与模型分类不同，建议结合原始波形复核。
        </p>
        <p v-if="entry.prediction?.within_calibration_fit_range === false" class="an-warn">
          模型距离位于标定范围外，当前结果为外推值。
        </p>
        <p v-if="entry.prediction?.delay_samples != null" class="an-muted">
          发射脉冲 T 与故障回波 F 相隔 {{ numberText(entry.prediction.delay_samples) }} 个采样点。{{
            entry.prediction.status === 'uncalibrated'
              ? '配置电缆标定后可换算距离。'
              : '模型测距使用这段间隔。'
          }}
        </p>
        <p v-else-if="entry.prediction?.status === 'normal'" class="an-muted">
          本帧判为正常，故障距离留空；E 表示已确认的电缆末端回波。
        </p>
        <p class="an-muted">人工换算：{{ manual.note }}</p>
      </div>
      <figure v-if="entry.prediction" class="aw-threshold">
        <figcaption>检测评分与确认阈值</figcaption>
        <div class="aw-score-scale" aria-hidden="true">
          <span>0</span><span>{{ numberText(detectionThreshold) }} 阈值</span><span>1</span>
        </div>
        <div
          v-for="m in readings"
          :key="m.key"
          class="aw-score-reading"
          role="img"
          :aria-label="
            m.name +
            '，评分 ' +
            numberText(m.score, 3) +
            (m.score >= detectionThreshold ? '，达到阈值' : '，低于阈值') +
            (m.point == null ? '，无确认点位' : '，已确认点位')
          "
        >
          <span>{{ m.name }}</span>
          <div class="aw-score-track" aria-hidden="true">
            <i :style="{ left: detectionThreshold * 100 + '%' }"></i
            ><b :style="{ left: m.score * 100 + '%', background: m.color }"></b>
          </div>
          <span>{{ numberText(m.score, 3) }}</span>
        </div>
        <p class="an-muted">虚线表示阈值，圆点表示检测分数；已确认位置在共用波形中标注。</p>
      </figure>
    </div>
    <!-- 当前记录的信息已在共用区域显示，页脚只放研判操作。 -->
    <footer class="an-foot">
      <div class="an-controls">
        <RouterLink :to="{ path: '/analysis/comparison', query: { view: 'device' } }"
          >对照设备上报</RouterLink
        ><button
          type="button"
          class="an-primary"
          :disabled="!entry.prediction"
          @click="store.save('待复核')"
        >
          加入待复核
        </button>
      </div>
    </footer>
  </section>
</template>
