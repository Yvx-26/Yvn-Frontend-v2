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
import './comparison/comparison.css'
const store = useAnalysisStore(),
  route = useRoute()
const mode = ref<'wave' | 'device'>(route.query.view === 'device' ? 'device' : 'wave')
const customView = ref(false)
const viewReset = ref(0)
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
  const value = (e.target as HTMLSelectElement).value
  void store.selectFrame(value ? Number(value) : null, 'reference')
}
// 预设按钮可随时退出滚轮缩放，重复点击同一预设也会复位两张图。
function setFull(value: boolean) {
  store.options.full = value
  customView.value = false
  viewReset.value++
}
</script>
<template>
  <AnalysisWorkspace
    class="analysis-comparison-page"
    :class="{ 'ac-device-mode': mode === 'device' }"
  >
    <!-- 设备、当前记录和参考记录在同一选择栏，模式切换不会清空已读取的两帧。 -->
    <template #source-extra>
      <label v-if="mode === 'wave'" class="ac-reference-selector">
        参考记录
        <select
          :value="store.referenceId ?? ''"
          :disabled="!store.main || !choices.length"
          :aria-busy="store.busyReference"
          @change="chooseReference"
        >
          <option v-if="store.referenceId === null" value="">选择参考记录</option>
          <option v-for="r in choices" :key="r.id" :value="r.id">
            #{{ r.id }} · {{ r.phase }} · {{ r.time.replace('T', ' ') }}
          </option>
        </select>
      </label>
    </template>
    <template #default>
      <section
        v-if="store.main"
        class="an-panel ac-surface"
        :class="{ 'is-split': mode === 'wave' && store.options.layout === 'split' }"
        :aria-label="mode === 'wave' ? '同设备双帧对比' : '模型与设备结果对照'"
      >
        <header class="ac-toolbar">
          <div class="an-segments" aria-label="对比方式">
            <button type="button" :aria-pressed="mode === 'wave'" @click="mode = 'wave'">
              双帧波形
            </button>
            <button type="button" :aria-pressed="mode === 'device'" @click="mode = 'device'">
              模型与设备
            </button>
          </div>
          <div v-if="mode === 'wave' && store.second" class="ac-view-controls">
            <div class="ac-tool-group">
              <span>布局</span>
              <div class="an-segments" aria-label="波形布局">
                <button
                  type="button"
                  :aria-pressed="store.options.layout === 'overlay'"
                  @click="store.options.layout = 'overlay'"
                >
                  叠加
                </button>
                <button
                  type="button"
                  :aria-pressed="store.options.layout === 'split'"
                  @click="store.options.layout = 'split'"
                >
                  分图
                </button>
              </div>
            </div>
            <div class="ac-tool-group">
              <span>对齐</span>
              <div class="an-segments" aria-label="波形对齐方式">
                <button
                  type="button"
                  :aria-pressed="store.options.align === 'sample'"
                  @click="store.options.align = 'sample'"
                >
                  采样点对齐
                </button>
                <button
                  type="button"
                  :aria-pressed="store.options.align === 'tx'"
                  :disabled="!ready"
                  :title="!ready ? '两条记录都需要模型发射位置或人工 A 点' : undefined"
                  @click="store.options.align = 'tx'"
                >
                  发射点对齐
                </button>
              </div>
            </div>
            <div class="ac-tool-group">
              <span>范围</span>
              <div class="an-segments" aria-label="波形显示范围">
                <button
                  type="button"
                  :aria-pressed="!store.options.full && !customView"
                  @click="setFull(false)"
                >
                  局部
                </button>
                <button
                  type="button"
                  :aria-pressed="store.options.full && !customView"
                  @click="setFull(true)"
                >
                  全波形
                </button>
              </div>
            </div>
          </div>
          <p v-else-if="mode === 'device'" class="an-muted">
            核对同一条上传记录的模型判断与设备上报。
          </p>
        </header>
        <template v-if="mode === 'wave'">
          <ComparisonPlots
            v-if="store.second"
            :main="store.main"
            :reference="store.second"
            :options="store.options"
            :view-reset="viewReset"
            workspace
            @view-change="customView = $event"
            @reset="setFull(true)"
          />
          <div v-else class="an-empty ac-empty" role="status">
            <strong>{{ store.busyReference ? '正在读取参考波形' : '暂未获得参考波形' }}</strong>
            <p>
              {{
                store.referenceError ||
                (store.busyReference
                  ? '读取完成后将与当前记录一起展示。'
                  : '当前设备暂无其他可对比记录。')
              }}
            </p>
            <button
              v-if="store.referenceError"
              type="button"
              @click="store.selectFrame(store.referenceId, 'reference')"
            >
              重新读取
            </button>
          </div>
          <footer v-if="store.second" class="ac-footer">
            <div class="ac-context">
              <span v-if="store.main.wave.phase !== store.second.wave.phase" class="an-warn"
                >相间不同 · 当前 {{ store.main.wave.phase }} / 参考
                {{ store.second.wave.phase }}</span
              >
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
              >
              <span v-else>发射点对齐需要两帧的发射位置，可分别解析或在工作台人工选峰。</span>
            </div>
            <div class="an-controls ac-save-actions">
              <template v-if="!ready">
                <ModelAction
                  v-if="!store.main.prediction"
                  :wave="store.main.wave"
                  label="解析当前帧"
                />
                <ModelAction
                  v-if="!store.second.prediction && store.second.wave.device.startsWith('v5:')"
                  :wave="store.second.wave"
                  label="解析参考帧"
                />
              </template>
              <button type="button" class="an-primary" @click="store.save('双帧对比')">
                保存对比记录
              </button>
            </div>
          </footer>
        </template>
        <!-- 同帧结果并列显示，设备三分类和模型五分类保留各自来源。 -->
        <div v-else class="ac-device-view">
          <div class="an-duo">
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
          <details v-if="store.main.wave.validation" class="an-panel an-pad">
            <summary>查看离线验证集的采集标注</summary>
            <p>
              {{ faultName(store.main.wave.validation.type) }} · 已知故障距离
              {{ distanceText(store.main.wave.validation.distance) }}
            </p>
          </details>
          <div v-if="store.main.prediction" class="ac-device-actions">
            <button type="button" @click="store.save('待复核')">加入待复核</button>
          </div>
        </div>
      </section>
    </template>
  </AnalysisWorkspace>
</template>
