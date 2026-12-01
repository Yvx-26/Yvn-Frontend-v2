<script setup lang="ts">
import { computed } from 'vue'
import { useAnalysisStore } from '@/stores/analysis'
import {
  calibration,
  distanceText,
  measure,
  numberText,
  validPoint,
} from '@/domain/analysis/measurement'

defineProps<{ mode: 'peaks' | 'distance' }>()
const active = defineModel<'a' | 'b'>('active', { required: true })
const emit = defineEmits<{ 'change-step': [step: 'peaks' | 'distance' | 'conclusion'] }>()
const store = useAnalysisStore()
const hand = computed(() => store.main?.cursors)
const prediction = computed(() => store.main?.prediction)
const result = computed(() =>
  store.main ? measure(store.main.cursors, store.main.wave.samples.length) : null,
)
const delta = computed(() =>
  result.value?.distance != null && prediction.value?.distance_m != null
    ? result.value.distance - prediction.value.distance_m
    : null,
)
const peaksReady = computed(() =>
  Boolean(
    hand.value &&
    store.main &&
    validPoint(hand.value.a, store.main.wave.samples.length) &&
    validPoint(hand.value.b, store.main.wave.samples.length) &&
    hand.value.b! > hand.value.a!,
  ),
)

// 输入框和图上取点共用当前记录的人工草稿，模型的小数点位始终保留原值。
function update(key: 'a' | 'b' | 'period' | 'speed', event: Event) {
  const value = (event.target as HTMLInputElement).valueAsNumber
  if (hand.value) hand.value[key] = Number.isFinite(value) ? value : null
}
function copyPeaks() {
  const p = prediction.value
  if (hand.value && p?.tx_sample != null && p.fault_sample != null) {
    hand.value.a = Math.round(p.tx_sample)
    hand.value.b = Math.round(p.fault_sample)
    active.value = 'a'
  }
}
</script>

<template>
  <section
    v-if="store.main && hand && result"
    class="an-panel aw-ranging"
    :aria-label="mode === 'peaks' ? '人工选峰' : '距离换算'"
  >
    <header class="an-head">
      <h3>{{ mode === 'peaks' ? '人工选峰' : '距离换算' }}</h3>
      <div class="an-controls">
        <button
          v-if="mode === 'peaks'"
          type="button"
          :disabled="prediction?.tx_sample == null || prediction.fault_sample == null"
          @click="copyPeaks"
        >
          取模型落点（取整）
        </button>
        <button v-else type="button" @click="emit('change-step', 'peaks')">返回波形选峰</button>
      </div>
    </header>
    <div class="an-body">
      <template v-if="mode === 'peaks'">
        <div class="an-segments aw-peak-mode" aria-label="当前选峰游标">
          <button type="button" :aria-pressed="active === 'a'" @click="active = 'a'">
            选发射峰 A
          </button>
          <button type="button" :aria-pressed="active === 'b'" @click="active = 'b'">
            选故障反射峰 B
          </button>
        </div>
        <div class="an-fields aw-peak-inputs">
          <label
            >发射峰 A（点）<input
              type="number"
              min="0"
              :max="store.main.wave.samples.length - 1"
              step="1"
              :value="hand.a"
              placeholder="点击波形或输入点号"
              @input="update('a', $event)"
          /></label>
          <label
            >故障反射峰 B（点）<input
              type="number"
              min="1"
              :max="store.main.wave.samples.length - 1"
              step="1"
              :value="hand.b"
              placeholder="点击波形或输入点号"
              @input="update('b', $event)"
          /></label>
        </div>
        <p class="an-muted">
          点击波形放置当前游标，选定 A 后自动切换到 B。人工取点不会改写模型落点。
        </p>
      </template>
      <template v-else>
        <div class="aw-distance-controls">
          <label class="an-field"
            >换算方式<select v-model="hand.method">
              <option value="calibration">电缆标定公式</option>
              <option value="velocity">采样周期与波速</option>
            </select></label
          >
          <label class="an-field"
            >电缆标定<select v-model="hand.calibrated">
              <option :value="true">V5 开路标定</option>
              <option :value="false">未配置</option>
            </select></label
          >
          <template v-if="hand.method === 'velocity'">
            <label class="an-field"
              >采样周期 Tₛ（ns）<input
                type="number"
                min="0"
                step="any"
                :value="hand.period"
                @input="update('period', $event)"
            /></label>
            <label class="an-field"
              >传播速度 v（m/μs）<input
                type="number"
                min="0"
                step="any"
                :value="hand.speed"
                @input="update('speed', $event)"
            /></label>
          </template>
        </div>
        <p class="an-muted">
          人工 A / B：{{ hand.a ?? '—' }} / {{ hand.b ?? '—' }} 点<span v-if="result.delay != null">
            · 点差 {{ result.delay }}</span
          >
        </p>
        <code class="an-formula">{{
          hand.method === 'velocity'
            ? 'd = v × (B − A) × (Tₛ / 1000) / 2'
            : 'd = ' +
              calibration.slope.toFixed(6) +
              ' × (B − A) + ' +
              calibration.intercept.toFixed(6) +
              ' m'
        }}</code>
      </template>
    </div>
    <footer class="aw-distance-result">
      <template v-if="mode === 'distance'">
        <dl class="aw-distance-values" aria-label="测距结果">
          <div>
            <dt>模型距离</dt>
            <dd>{{ distanceText(prediction?.distance_m) }}</dd>
            <small v-if="prediction?.within_calibration_fit_range === false" class="an-warn"
              >标定范围外 · 外推值</small
            >
          </div>
          <div>
            <dt>人工距离</dt>
            <dd class="aw-manual-value">
              <output>{{ distanceText(result.distance) }}</output>
            </dd>
            <small>{{ result.note }}</small>
          </div>
          <div v-if="delta != null">
            <dt>人工 − 模型</dt>
            <dd>{{ delta >= 0 ? '+' : '' }}{{ numberText(delta) }} m</dd>
          </div>
        </dl>
        <div class="an-controls">
          <button
            type="button"
            :disabled="result.distance == null && prediction?.distance_m == null"
            @click="store.save('行波测距')"
          >
            保存测距记录</button
          ><button type="button" class="an-primary" @click="emit('change-step', 'conclusion')">
            查看研判结论
          </button>
        </div>
      </template>
      <template v-else
        ><span>{{ peaksReady ? '人工双峰已选定，可继续换算距离。' : result.note }}</span
        ><button type="button" class="an-primary" @click="emit('change-step', 'distance')">
          继续距离换算
        </button></template
      >
    </footer>
  </section>
</template>
