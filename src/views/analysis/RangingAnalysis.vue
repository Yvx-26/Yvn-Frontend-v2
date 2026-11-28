<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useAnalysisStore } from '@/stores/analysis'
import {
  calibration,
  distanceText,
  faultName,
  measure,
  numberText,
  statusNames,
} from '@/domain/analysis/measurement'
import AnalysisWorkspace from './components/AnalysisWorkspace.vue'
import ModelAction from './components/ModelAction.vue'
import WavePanel from './components/WavePanel.vue'
const store = useAnalysisStore(),
  active = ref<'a' | 'b'>('a')
const hand = computed(() => store.main?.cursors),
  prediction = computed(() => store.main?.prediction)
const result = computed(() =>
  store.main ? measure(store.main.cursors, store.main.wave.samples.length) : null,
)
const delta = computed(() =>
  result.value?.distance != null && prediction.value?.distance_m != null
    ? result.value.distance - prediction.value.distance_m
    : null,
)
watch(
  () => store.current,
  () => {
    active.value = 'a'
  },
)
// 图上取点和数值输入修改同一份人工草稿，独立保留模型的原始小数点位。
function pick(index: number) {
  if (hand.value) {
    hand.value[active.value] = index
    if (active.value === 'a') active.value = 'b'
  }
}
function update(key: 'a' | 'b' | 'period' | 'speed', event: Event) {
  const v = (event.target as HTMLInputElement).valueAsNumber
  if (hand.value) hand.value[key] = Number.isFinite(v) ? v : null
}
function copyPeaks() {
  const p = prediction.value
  if (hand.value && p?.tx_sample != null && p.fault_sample != null) {
    hand.value.a = Math.round(p.tx_sample)
    hand.value.b = Math.round(p.fault_sample)
  }
}
</script>
<template>
  <AnalysisWorkspace class="an-range-page">
    <template v-if="store.main && hand && result">
      <WavePanel
        class="an-range-wave"
        :entry="store.main"
        manual
        title="模型落点与人工游标"
        @pick="pick"
      >
        <template #controls>
          <div class="an-foot">
            <div class="an-segments">
              <button :aria-pressed="active === 'a'" @click="active = 'a'">选发射峰 A</button>
              <button :aria-pressed="active === 'b'" @click="active = 'b'">选故障反射峰 B</button>
            </div>
            <span>点击波形放置游标，也可输入点号。</span>
          </div>
        </template>
      </WavePanel>

      <div class="an-panel an-range-settings">
        <div class="an-range-columns">
          <section aria-label="模型测距">
            <header class="an-head">
              <h3>模型测距</h3>
              <span v-if="prediction" class="an-pill">{{ statusNames[prediction.status] }}</span>
              <ModelAction v-else :wave="store.main.wave" />
            </header>
            <div class="an-body">
              <!-- 已解析时显示模型依据；等待推理时用明确标注来源的设备上报值供核对。 -->
              <div class="an-range-basis">
                <label class="an-field"
                  >电缆标定
                  <select v-model="hand.calibrated">
                    <option :value="true">V5 开路标定</option>
                    <option :value="false">未配置</option>
                  </select>
                </label>
                <dl class="an-range-facts">
                  <div>
                    <dt>{{ prediction ? '模型分类' : '设备上报类型' }}</dt>
                    <dd>
                      {{ faultName(prediction ? prediction.class : store.main.wave.reported) }}
                    </dd>
                  </div>
                  <div>
                    <dt>{{ prediction ? '模型采样点差' : '设备上报距离' }}</dt>
                    <dd>
                      {{
                        prediction
                          ? prediction.delay_samples == null
                            ? '—'
                            : numberText(prediction.delay_samples) + ' 点'
                          : distanceText(store.main.wave.reportedDistance)
                      }}
                    </dd>
                  </div>
                </dl>
              </div>
              <code v-if="hand.calibrated" class="an-formula"
                >d = {{ calibration.slope.toFixed(6) }} × Δn +
                {{ calibration.intercept.toFixed(6) }} m</code
              >
            </div>
          </section>

          <section aria-label="人工双游标测距">
            <header class="an-head">
              <h3>人工双游标测距</h3>
              <div class="an-controls">
                <label
                  >换算方式
                  <select v-model="hand.method">
                    <option value="calibration">电缆标定公式</option>
                    <option value="velocity">采样周期与波速</option>
                  </select>
                </label>
                <button v-if="prediction?.fault_sample != null" @click="copyPeaks">
                  取模型落点（取整）
                </button>
              </div>
            </header>
            <div class="an-body">
              <div class="an-fields an-range-inputs">
                <label
                  >发射峰 A（点）<input
                    type="number"
                    min="0"
                    :max="store.main.wave.samples.length - 1"
                    step="1"
                    placeholder="选点或输入"
                    :value="hand.a"
                    @input="update('a', $event)"
                /></label>
                <label
                  >故障反射峰 B（点）<input
                    type="number"
                    min="1"
                    :max="store.main.wave.samples.length - 1"
                    step="1"
                    placeholder="选点或输入"
                    :value="hand.b"
                    @input="update('b', $event)"
                /></label>
                <template v-if="hand.method === 'velocity'">
                  <label
                    >采样周期 Tₛ（ns）<input
                      type="number"
                      min="0"
                      step="any"
                      :value="hand.period"
                      @input="update('period', $event)"
                  /></label>
                  <label
                    >传播速度 v（m/μs）<input
                      type="number"
                      min="0"
                      step="any"
                      :value="hand.speed"
                      @input="update('speed', $event)"
                  /></label>
                </template>
              </div>
              <code class="an-formula">{{
                hand.method === 'velocity'
                  ? 'd = v × (B − A) × (Tₛ / 1000) / 2'
                  : 'd = k × (B − A) + b'
              }}</code>
            </div>
          </section>
        </div>

        <!-- 汇总两种测距及其差值，缺少可靠距离时保留空值与原因。 -->
        <footer class="an-range-result" aria-label="测距结果">
          <dl class="an-range-values">
            <div>
              <dt>模型距离</dt>
              <dd>{{ distanceText(prediction?.distance_m) }}</dd>
              <small v-if="prediction?.within_calibration_fit_range === false" class="an-warn"
                >标定范围外 · 外推值</small
              >
            </div>
            <div>
              <dt>人工距离</dt>
              <dd class="an-hand-value">
                <output>{{ distanceText(result.distance) }}</output>
              </dd>
              <small
                >{{ result.note
                }}<template v-if="result.delay != null"> · 点差 {{ result.delay }}</template></small
              >
            </div>
            <div v-if="delta != null">
              <dt>人工 − 模型</dt>
              <dd>{{ delta >= 0 ? '+' : '' }}{{ delta.toFixed(2) }} m</dd>
            </div>
          </dl>
          <button
            class="an-primary"
            :disabled="result.distance == null && prediction?.distance_m == null"
            @click="store.save('行波测距')"
          >
            保存测距记录
          </button>
        </footer>
      </div>
    </template>
  </AnalysisWorkspace>
</template>
