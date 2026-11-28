<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAnalysisStore } from '@/stores/analysis'
import {
  distanceText,
  faultName,
  numberText,
  origin,
  statusNames,
  validPoint,
} from '@/domain/analysis/measurement'
import AnalysisWorkspace from './components/AnalysisWorkspace.vue'
import ComparisonPlots from './components/ComparisonPlots.vue'
import ModelAction from './components/ModelAction.vue'
const store = useAnalysisStore(),
  route = useRoute()
const mode = ref<'wave' | 'device'>(route.query.view === 'device' ? 'device' : 'wave')
const choices = computed(() => store.rows.filter((r) => r.id !== store.currentId))
const ready = computed(() => origin(store.main) != null && origin(store.second) != null)
watch(
  () => route.query.view,
  (view) => {
    if (view === 'device') mode.value = 'device'
  },
)
// 优先选同设备同相间的参考帧。获取参考波形只做回放，不触发任一帧的推理。
watch(
  [() => store.current, choices, mode],
  () => {
    if (mode.value !== 'wave' || !store.current || store.referenceId !== null) return
    const row = choices.value.find((r) => r.phase === store.current?.phase) ?? choices.value[0]
    if (row) void store.selectFrame(row.id, 'reference')
  },
  { immediate: true },
)
watch(ready, (ok) => {
  if (!ok) store.options.align = 'sample'
})
function chooseReference(e: Event) {
  void store.selectFrame(Number((e.target as HTMLSelectElement).value), 'reference')
}
</script>
<template>
  <AnalysisWorkspace
    ><template v-if="store.main">
      <div class="an-segments an-mode">
        <button :aria-pressed="mode === 'wave'" @click="mode = 'wave'">双帧波形</button
        ><button :aria-pressed="mode === 'device'" @click="mode = 'device'">模型与设备</button>
      </div>
      <template v-if="mode === 'wave'"
        ><section class="an-panel">
          <header class="an-head">
            <h3>同设备双帧对比</h3>
            <label
              >参考记录<select :value="store.referenceId ?? ''" @change="chooseReference">
                <option v-if="store.referenceId === null" value="">选择参考记录</option>
                <option v-for="r in choices" :key="r.id" :value="r.id">
                  #{{ r.id }} · {{ r.phase }} · {{ r.time }}
                </option>
              </select></label
            >
          </header>
          <template v-if="store.second"
            ><div class="an-foot">
              <div class="an-segments">
                <button
                  :aria-pressed="store.options.layout === 'overlay'"
                  @click="store.options.layout = 'overlay'"
                >
                  叠加</button
                ><button
                  :aria-pressed="store.options.layout === 'split'"
                  @click="store.options.layout = 'split'"
                >
                  分图
                </button>
              </div>
              <div class="an-segments">
                <button
                  :aria-pressed="store.options.align === 'sample'"
                  @click="store.options.align = 'sample'"
                >
                  采样点对齐</button
                ><button
                  :aria-pressed="store.options.align === 'tx'"
                  :disabled="!ready"
                  @click="store.options.align = 'tx'"
                >
                  发射点对齐
                </button>
              </div>
              <div class="an-segments">
                <button :aria-pressed="!store.options.full" @click="store.options.full = false">
                  局部</button
                ><button :aria-pressed="store.options.full" @click="store.options.full = true">
                  全波形
                </button>
              </div>
            </div>
            <ComparisonPlots
              :main="store.main"
              :reference="store.second"
              :options="store.options"
            />
            <div class="an-foot">
              <span v-if="ready"
                >发射基准 · 当前
                {{
                  validPoint(store.main.cursors.a, store.main.wave.samples.length)
                    ? '人工 A'
                    : '模型 TX'
                }}
                {{ numberText(origin(store.main)) }} 点 / 参考
                {{
                  validPoint(store.second.cursors.a, store.second.wave.samples.length)
                    ? '人工 A'
                    : '模型 TX'
                }}
                {{ numberText(origin(store.second)) }} 点</span
              ><span v-else>发射点对齐需要两帧的发射位置，可分别解析或在测距页选点。</span>
              <div v-if="!ready" class="an-controls">
                <ModelAction
                  v-if="!store.main.prediction"
                  :wave="store.main.wave"
                  label="解析当前帧"
                /><ModelAction
                  v-if="!store.second.prediction && store.second.wave.device.startsWith('v5:')"
                  :wave="store.second.wave"
                  label="解析参考帧"
                />
              </div>
            </div>
          </template>
          <div v-else class="an-empty">
            <p>
              {{
                store.busyReference
                  ? '正在读取参考波形'
                  : store.referenceError || '当前设备暂无其他可对比记录'
              }}
            </p>
            <button
              v-if="store.referenceError"
              @click="store.selectFrame(store.referenceId, 'reference')"
            >
              重新读取
            </button>
          </div>
        </section>
        <div v-if="store.second" class="an-actions">
          <button class="an-primary" @click="store.save('双帧对比')">保存对比记录</button>
        </div></template
      >
      <!-- 同帧结果并列显示，设备三分类和模型五分类保留各自来源。 -->
      <template v-else
        ><div class="an-duo">
          <section class="an-panel">
            <header class="an-head">
              <h3>EchoNet 模型</h3>
              <small>波形五分类</small>
            </header>
            <div class="an-body">
              <template v-if="store.main.prediction"
                ><strong class="an-number">{{ faultName(store.main.prediction.class) }}</strong>
                <div class="an-facts">
                  <div>
                    故障距离<b>{{ distanceText(store.main.prediction.distance_m) }}</b>
                  </div>
                  <div>
                    定位状态<b>{{ statusNames[store.main.prediction.status] }}</b>
                  </div>
                </div></template
              ><ModelAction v-else :wave="store.main.wave" />
            </div>
          </section>
          <section class="an-panel">
            <header class="an-head">
              <h3>设备原始上报</h3>
              <small>同一采集帧 · 三分类</small>
            </header>
            <div class="an-body">
              <strong class="an-number">{{ faultName(store.main.wave.reported) }}</strong>
              <div class="an-facts">
                <div>
                  设备距离<b>{{ distanceText(store.main.wave.reportedDistance) }}</b>
                </div>
                <div>
                  上传记录<b>#{{ store.main.wave.id }} · {{ store.main.wave.phase }}</b>
                </div>
              </div>
            </div>
          </section>
        </div>
        <p v-if="store.main.prediction && store.main.wave.reported" class="an-notice">
          模型与设备的类别{{
            store.main.prediction.class === store.main.wave.reported ? '一致' : '不同，建议复核'
          }}。
        </p>
        <details v-if="store.main.wave.validation" class="an-panel an-pad an-gap">
          <summary>查看离线验证集的采集标注</summary>
          <p>
            {{ faultName(store.main.wave.validation.type) }} · 已知故障距离
            {{ distanceText(store.main.wave.validation.distance) }}
          </p>
        </details>
        <div v-if="store.main.prediction" class="an-actions">
          <button @click="store.save('待复核')">加入待复核</button>
        </div></template
      >
    </template></AnalysisWorkspace
  >
</template>
