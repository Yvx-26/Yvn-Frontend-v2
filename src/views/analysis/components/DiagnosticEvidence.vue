<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  detectionThreshold,
  faultName,
  landmarkReadings,
  markers,
  numberText,
  rankedClasses,
  type WaveSnapshot,
  type PlotMarker,
} from '@/domain/analysis/measurement'
import WaveChart from './WaveChart.vue'

const props = defineProps<{ entry: WaveSnapshot }>()
const focus = ref('echo')
const pins = computed(() => markers(props.entry.prediction))
const readings = computed(() =>
  props.entry.prediction ? landmarkReadings(props.entry.prediction) : [],
)

// 仅用模型实际返回的点位标图。切换记录时回到回波区，以免沿用上一帧的局部窗口。
watch(
  () => props.entry.wave,
  () => {
    focus.value = 'echo'
  },
)
const domain = computed<[number, number]>(() => {
  const end = props.entry.wave.samples.length - 1
  if (focus.value === 'full') return [0, end]
  const mark = pins.value.find((m) => m.label === focus.value)
  if (mark) {
    const start = Math.max(0, Math.min(Math.round(mark.point) - 48, end - 96))
    return [start, Math.min(end, start + 96)]
  }
  return [
    0,
    Math.min(end, Math.max(650, ...pins.value.map((m) => Math.ceil((m.point + 20) / 50) * 50))),
  ]
})
function showLandmark(m: PlotMarker) {
  focus.value = focus.value === m.label ? 'echo' : m.label
}

// 直接用原始概率计算前两名的百分点差，避免分别四舍五入后丢失接近 0 或 100 的差异。
const classReading = computed(() => {
  if (!props.entry.prediction) return ''
  const [first, second] = rankedClasses(props.entry.prediction)
  if (!first || !second) return ''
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
  <section class="diagnosis-evidence" :class="{ 'an-panel': !entry.prediction }">
    <div class="diagnosis-evidence-grid" :class="{ 'has-result': entry.prediction }">
      <div class="diagnosis-trace" :class="{ 'an-panel': entry.prediction }">
        <header class="an-head">
          <h3>{{ entry.prediction ? '回波位置核对' : '原始波形预览' }}</h3>
          <div class="an-segments" aria-label="波形显示范围">
            <button :aria-pressed="focus === 'echo'" @click="focus = 'echo'">回波区</button>
            <button :aria-pressed="focus === 'full'" @click="focus = 'full'">全波形</button>
          </div>
        </header>
        <WaveChart :wave="entry.wave" :domain="domain" :markers="pins" />
        <div v-if="entry.prediction" class="diagnosis-landmarks">
          <template v-if="pins.length">
            <span>放大点位</span>
            <button
              v-for="m in pins"
              :key="m.label"
              :aria-pressed="focus === m.label"
              @click="showLandmark(m)"
            >
              <b :style="{ color: m.color }">{{ m.label }}</b
              >{{ m.name }}
            </button>
          </template>
          <span v-else>本帧尚无可定位的模型点位。</span>
        </div>
      </div>

      <aside v-if="entry.prediction" class="an-panel diagnosis-reading">
        <header class="an-head"><h3>研判解读</h3></header>
        <div class="diagnosis-reading-body">
          <section>
            <h4>类别差距</h4>
            <p>{{ classReading }}</p>
            <p
              v-if="entry.wave.reported && entry.wave.reported !== entry.prediction.class"
              class="an-warn"
            >
              设备上报{{ faultName(entry.wave.reported) }}，与模型分类不同。
            </p>
          </section>
          <figure class="diagnosis-threshold">
            <figcaption>检测评分与阈值</figcaption>
            <div class="diagnosis-scale" aria-hidden="true">
              <div>
                <span>0</span
                ><span :style="{ left: detectionThreshold * 100 + '%' }"
                  >{{ numberText(detectionThreshold) }} 阈值</span
                ><span>1</span>
              </div>
            </div>
            <!-- 圆点表示检测分数，虚线表示阈值；只有存在确认位置的事件才可在左图中放大。 -->
            <div
              v-for="m in readings"
              :key="m.key"
              class="diagnosis-score-row"
              role="img"
              :aria-label="
                m.name +
                '，评分 ' +
                numberText(m.score, 3) +
                (m.score >= detectionThreshold ? '，达到阈值，' : '，低于阈值，') +
                (m.point == null ? '无确认点位' : '已确认点位')
              "
            >
              <span>{{ m.name }}</span>
              <span class="diagnosis-track" aria-hidden="true">
                <i :style="{ left: detectionThreshold * 100 + '%' }"></i>
                <b :style="{ left: m.score * 100 + '%', background: m.color }"></b>
              </span>
              <span :class="{ met: m.score >= detectionThreshold }">{{
                m.score >= detectionThreshold ? '达到阈值' : '低于阈值'
              }}</span>
            </div>
          </figure>
          <p v-if="entry.prediction.delay_samples != null">
            发射脉冲 T 与故障回波 F 相隔 {{ numberText(entry.prediction.delay_samples) }} 个采样点。
            {{
              entry.prediction.status === 'uncalibrated'
                ? '配置电缆标定后可换算距离。'
                : '测距采用这段间隔。'
            }}
          </p>
          <p
            v-else-if="
              entry.prediction.status === 'normal' && entry.prediction.terminal_sample != null
            "
          >
            E 标记的是电缆末端回波。本帧判为正常，故障距离留空。
          </p>
        </div>
      </aside>
    </div>
    <footer class="an-foot" :class="{ 'an-panel': entry.prediction }"><slot /></footer>
  </section>
</template>
