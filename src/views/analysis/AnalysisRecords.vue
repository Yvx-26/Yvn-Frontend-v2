<script setup lang="ts">
import { computed, shallowRef } from 'vue'
import { useAnalysisStore } from '@/stores/analysis'
import {
  deviceLabel,
  distanceText,
  faultName,
  measure,
  statusNames,
  type AnalysisRecord,
} from '@/domain/analysis/measurement'
import AnalysisWorkspace from './components/AnalysisWorkspace.vue'
import WavePanel from './components/WavePanel.vue'
import DiagnosticResult from './components/DiagnosticResult.vue'
import ComparisonPlots from './components/ComparisonPlots.vue'
const store = useAnalysisStore(),
  selected = shallowRef<AnalysisRecord | null>(null)
const manual = computed(() =>
  selected.value
    ? measure(selected.value.main.cursors, selected.value.main.wave.samples.length)
    : null,
)
// 回看直接读取保存时的快照，保留当时的标定、人工点位以及用于对比的参考波形。
function summary(r: AnalysisRecord) {
  if (r.reference)
    return (
      '#' +
      r.main.wave.id +
      ' / #' +
      r.reference.wave.id +
      ' · ' +
      (r.options.layout === 'split' ? '分图' : '叠加')
    )
  if (r.kind === '行波测距')
    return (
      '人工 ' +
      distanceText(measure(r.main.cursors, r.main.wave.samples.length).distance) +
      ' / 模型 ' +
      distanceText(r.main.prediction?.distance_m)
    )
  return (
    faultName(r.main.prediction?.class ?? null) +
    ' · ' +
    distanceText(r.main.prediction?.distance_m)
  )
}
</script>
<template>
  <AnalysisWorkspace archive>
    <section class="an-panel">
      <header class="an-head">
        <h3>已保存记录</h3>
        <small>当前浏览器 · {{ store.records.length }} 条</small>
      </header>
      <div v-if="store.records.length" class="an-table-wrap">
        <table>
          <thead>
            <tr>
              <th>设备 / 上传记录</th>
              <th>记录类型</th>
              <th>结果摘要</th>
              <th>保存时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(r, i) in store.records" :key="r.at + '-' + i">
              <td>{{ deviceLabel(r.main.wave.device) }} · #{{ r.main.wave.id }}</td>
              <td>{{ r.kind }}</td>
              <td>{{ summary(r) }}</td>
              <td>{{ new Date(r.at).toLocaleString('zh-CN', { hour12: false }) }}</td>
              <td>
                <button
                  :aria-pressed="selected === r"
                  @click="selected = selected === r ? null : r"
                >
                  {{ selected === r ? '收起' : '回看' }}
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-else class="an-empty">
        <strong>暂无解析记录</strong>
        <p>可从解析工作台或对比分析保存结果。</p>
        <RouterLink to="/analysis/workbench">选择上传记录</RouterLink>
      </div>
    </section>
    <template v-if="selected"
      ><section class="an-panel an-gap">
        <header class="an-head">
          <h3>{{ selected.kind }} · #{{ selected.main.wave.id }}</h3>
          <small>{{ selected.main.wave.time }} · {{ selected.main.wave.phase }}</small>
        </header>
        <div class="an-summary">
          <span
            >电缆标定 <b>{{ selected.main.cursors.calibrated ? 'V5 开路标定' : '未配置' }}</b></span
          ><template v-if="selected.main.prediction"
            ><span>EchoNet V5 · 第 83 轮</span
            ><span
              >{{ faultName(selected.main.prediction.class) }} ·
              {{ statusNames[selected.main.prediction.status] }}</span
            ><span
              >模型距离 <b>{{ distanceText(selected.main.prediction.distance_m) }}</b></span
            ></template
          >
        </div>
        <div v-if="selected.kind === '行波测距'" class="an-summary">
          <span
            >人工 A / B
            <b>{{ selected.main.cursors.a ?? '—' }} / {{ selected.main.cursors.b ?? '—' }}</b></span
          ><span
            >点差 <b>{{ manual?.delay ?? '—' }}</b></span
          ><span
            >换算
            <b>{{
              selected.main.cursors.method === 'calibration'
                ? '电缆标定'
                : (selected.main.cursors.period ?? '—') +
                  ' ns · ' +
                  (selected.main.cursors.speed ?? '—') +
                  ' m/μs'
            }}</b></span
          ><span
            >人工距离 <b>{{ distanceText(manual?.distance) }}</b></span
          >
        </div>
        <ComparisonPlots
          v-if="selected.reference"
          :main="selected.main"
          :reference="selected.reference"
          :options="selected.options"
        />
      </section>
      <template v-if="!selected.reference"
        ><WavePanel
          class="an-gap"
          :entry="selected.main"
          :show-cursors="selected.kind === '行波测距'"
          title="归档波形" /><DiagnosticResult
          v-if="selected.main.prediction"
          class="an-gap"
          :prediction="selected.main.prediction" /></template
    ></template>
  </AnalysisWorkspace>
</template>
