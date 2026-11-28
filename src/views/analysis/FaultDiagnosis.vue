<script setup lang="ts">
import { useAnalysisStore } from '@/stores/analysis'
import { distanceText, statusNames } from '@/domain/analysis/measurement'
import AnalysisWorkspace from './components/AnalysisWorkspace.vue'
import DiagnosticResult from './components/DiagnosticResult.vue'
import DiagnosticEvidence from './components/DiagnosticEvidence.vue'
import ModelAction from './components/ModelAction.vue'
import './diagnosis.css'

// 波形来自当前选帧；执行解析后，概率、阈值图与位置标记均读取这条记录的同一份预测。
const store = useAnalysisStore()
</script>
<template>
  <AnalysisWorkspace class="diagnosis-page">
    <template v-if="store.main">
      <DiagnosticResult v-if="store.main.prediction" :prediction="store.main.prediction" />
      <DiagnosticEvidence :entry="store.main">
        <template v-if="store.main.prediction">
          <div class="an-controls">
            <span class="an-pill">{{ statusNames[store.main.prediction.status] }}</span>
            <span v-if="store.main.prediction.distance_m != null"
              >故障距离 <strong>{{ distanceText(store.main.prediction.distance_m) }}</strong></span
            >
            <span
              v-if="store.main.prediction.within_calibration_fit_range === false"
              class="an-warn"
              >标定范围外 · 外推值</span
            >
          </div>
          <div class="an-controls">
            <RouterLink :to="{ path: '/analysis/comparison', query: { view: 'device' } }"
              >对照设备上报</RouterLink
            >
            <button class="an-primary" @click="store.save('待复核')">加入待复核</button>
          </div>
        </template>
        <template v-else
          ><span>记录 #{{ store.main.wave.id }} 待解析</span><ModelAction :wave="store.main.wave"
        /></template>
      </DiagnosticEvidence>
    </template>
  </AnalysisWorkspace>
</template>
