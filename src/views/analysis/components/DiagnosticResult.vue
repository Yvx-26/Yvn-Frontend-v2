<script setup lang="ts">
import { computed } from 'vue'
import {
  detectionThreshold,
  faultName,
  landmarkReadings,
  numberText,
  rankedClasses,
  type Prediction,
} from '@/domain/analysis/measurement'
const props = defineProps<{ prediction: Prediction }>()
// 五分类概率按大小排序；脉冲和回波的三个分数各自对应一个检测任务。
const ranking = computed(() => rankedClasses(props.prediction))
function probability(p: number) {
  return p === 0 ? '0%' : p < 0.001 ? '<0.1%' : p > 0.999 ? '>99.9%' : (p * 100).toFixed(1) + '%'
}
</script>
<template>
  <div class="an-duo">
    <section class="an-panel">
      <header class="an-head">
        <h3>故障类别概率</h3>
        <span class="an-pill">{{ faultName(prediction.class) }}</span>
      </header>
      <div class="an-body">
        <div v-for="[type, p] in ranking" :key="type" class="an-score">
          <span>{{ faultName(type) }}</span>
          <div>
            <i :style="{ width: p * 100 + '%' }" :class="{ lead: type === prediction.class }"></i>
          </div>
          <output>{{ probability(p) }}</output>
        </div>
      </div>
    </section>
    <section class="an-panel">
      <header class="an-head">
        <h3>脉冲与回波评分</h3>
        <small>确认阈值 {{ numberText(detectionThreshold) }}</small>
      </header>
      <div class="an-body an-facts">
        <div v-for="m in landmarkReadings(prediction)" :key="m.key">
          <span
            >{{ m.name
            }}<small>{{
              m.point == null ? '无确认点位' : numberText(m.point) + ' 点'
            }}</small></span
          ><b>{{ numberText(m.score, 3) }}</b>
        </div>
      </div>
    </section>
  </div>
</template>
