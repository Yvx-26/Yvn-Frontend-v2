<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAnalysisStore } from '@/stores/analysis'
import {
  distanceText,
  faultName,
  isExample,
  statusNames,
  validPoint,
} from '@/domain/analysis/measurement'
import AnalysisWorkspace from './components/AnalysisWorkspace.vue'
import ModelAction from './components/ModelAction.vue'
import WavePanel from './components/WavePanel.vue'
import DiagnosticResult from './components/DiagnosticResult.vue'
import UploadRecordList from './workbench/components/UploadRecordList.vue'
import RangingControls from './workbench/components/RangingControls.vue'
import DecisionPanel from './workbench/components/DecisionPanel.vue'
import RecordOverview from './workbench/components/RecordOverview.vue'
import './workbench/workbench.css'

const store = useAnalysisStore()
const route = useRoute()
const router = useRouter()
const steps = [
  { id: 'model', label: '模型判断', note: '分类与回波' },
  { id: 'peaks', label: '人工选峰', note: 'A / B 双游标' },
  { id: 'distance', label: '距离换算', note: '标定或传播公式' },
  { id: 'conclusion', label: '研判结论', note: '核对与复核' },
] as const
type Step = (typeof steps)[number]['id']
const step = computed<Step>(() => steps.find((item) => item.id === route.query.step)?.id ?? 'model')
const activePeak = ref<'a' | 'b'>('a')
const hand = computed(() => store.main?.cursors)

function setStep(next: Step) {
  syncSelection(next)
}
function chooseFrame(id: number) {
  if (store.currentId !== id || !store.main) void store.selectFrame(id)
  syncSelection()
}
// 图上仅在选峰步骤接受点击，切换步骤不销毁波形，也不改写已选游标或模型结果。
function pick(point: number) {
  if (
    step.value !== 'peaks' ||
    !hand.value ||
    !store.main ||
    !validPoint(point, store.main.wave.samples.length)
  )
    return
  hand.value[activePeak.value] = point
  if (activePeak.value === 'a') activePeak.value = 'b'
}
watch(
  () => store.current,
  () => {
    activePeak.value = 'a'
  },
)

// 地图和旧解析地址可携带确切帧号；选帧只读取波形，模型推理仍须显式点击。
watch(
  () => [route.query.device, route.query.frame],
  ([device, frame]) => {
    if (typeof device !== 'string' || !/^(live:.+|v5:[AB])$/.test(device)) return
    if (store.device !== device) void store.selectDevice(device)
    if (typeof frame !== 'string' || !Number.isSafeInteger(Number(frame)) || Number(frame) <= 0)
      return
    const id = Number(frame)
    if (store.currentId !== id || (!store.main && !store.busyFrame)) void store.selectFrame(id)
  },
  { immediate: true },
)

// 仅在用户主动选设备、选帧或切步骤时同步地址，后台目录返回不会打断跨页导航。
function syncSelection(next: Step = step.value) {
  const query = { ...route.query }
  query.step = next
  if (store.device) query.device = store.device
  if (store.currentId == null) delete query.frame
  else query.frame = String(store.currentId)
  void router.replace({ query, hash: route.hash })
}
</script>

<template>
  <AnalysisWorkspace library class="analysis-workbench-page" @select-device="syncSelection()">
    <div class="aw-layout">
      <UploadRecordList @select="chooseFrame" />
      <div class="aw-main">
        <nav class="aw-steps" aria-label="解析流程">
          <button
            v-for="(item, index) in steps"
            :key="item.id"
            type="button"
            :aria-pressed="step === item.id"
            :disabled="!store.main"
            @click="setStep(item.id)"
          >
            <b>{{ index + 1 }}</b
            ><span
              >{{ item.label }}<small>{{ item.note }}</small></span
            >
          </button>
        </nav>
        <template v-if="store.main">
          <WavePanel
            class="aw-wave"
            :entry="store.main"
            :manual="step === 'peaks'"
            show-cursors
            landmark-focus
            :title="'上传记录 #' + store.main.wave.id + ' · ' + store.main.wave.phase"
            @pick="pick"
          >
            <template #actions>
              <ModelAction
                v-if="!store.main.prediction"
                :wave="store.main.wave"
                label="运行模型判断"
              />
              <template v-else
                ><span class="an-pill">{{ statusNames[store.main.prediction.status] }}</span
                ><button type="button" @click="store.save('模型解析')">保存解析</button></template
              >
            </template>
            <div class="aw-wave-caption">
              <span
                >{{ store.main.wave.samples.length }} 点 ·
                {{ store.main.prediction ? 'EchoNet V5 / 第 83 轮' : '原始波形' }}</span
              ><span>{{
                step === 'peaks'
                  ? '点击波形放置 ' + activePeak.toUpperCase() + ' 游标'
                  : '切换流程步骤，继续使用当前波形与点位'
              }}</span>
            </div>
          </WavePanel>
          <!-- 切换记录或步骤时重置操作区；右侧结果分配剩余高度，与共用波形底部对齐。 -->
          <div
            :key="store.device + ':' + store.currentId + ':' + step"
            class="aw-stage-content"
            aria-live="polite"
          >
            <template v-if="step === 'model'">
              <template v-if="store.main.prediction">
                <div class="an-panel an-summary">
                  <span
                    >模型分类 <b>{{ faultName(store.main.prediction.class) }}</b></span
                  ><span
                    >模型距离 <b>{{ distanceText(store.main.prediction.distance_m) }}</b></span
                  ><span
                    v-if="store.main.prediction.within_calibration_fit_range === false"
                    class="an-warn"
                    >标定范围外 · 外推值</span
                  ><button type="button" @click="setStep('peaks')">继续人工选峰</button>
                </div>
                <DiagnosticResult class="aw-model-result" :prediction="store.main.prediction" />
              </template>
              <section v-else class="an-panel aw-pending-model">
                <div>
                  <h3>
                    {{
                      isExample(store.device)
                        ? '当前记录尚未执行模型判断'
                        : '当前记录可进行人工解析'
                    }}
                  </h3>
                  <p>
                    {{
                      isExample(store.device)
                        ? '运行模型判断后可查看分类与回波；也可先人工选峰。'
                        : '线上模型服务待接入，可先进行人工选峰与距离换算。'
                    }}
                  </p>
                </div>
                <button type="button" @click="setStep('peaks')">进入人工选峰</button>
              </section>
            </template>
            <RangingControls
              v-else-if="step === 'peaks' || step === 'distance'"
              v-model:active="activePeak"
              :mode="step"
              @change-step="setStep"
            />
            <DecisionPanel v-else :entry="store.main" />
            <!-- 概况补充待解析和选峰步骤，测距与研判步骤直接展示结果，避免重复堆叠。 -->
            <RecordOverview
              v-if="(step === 'model' && !store.main.prediction) || step === 'peaks'"
              :entry="store.main"
              :show-measurement="step === 'model'"
              :compact="step === 'peaks'"
            />
          </div>
        </template>
        <section v-else class="an-panel aw-idle">
          <header class="an-head"><h3>共用波形区域</h3></header>
          <div class="an-empty an-preview-idle" role="status">
            <strong>{{
              store.busyFrame
                ? '正在读取波形'
                : store.frameError
                  ? '波形读取失败'
                  : '请选择一条上传记录'
            }}</strong>
            <p>
              {{
                store.frameError ||
                '选定设备与记录后，在同一工作台完成模型判断、人工选峰、距离换算和研判。'
              }}
            </p>
            <button
              v-if="store.frameError"
              type="button"
              @click="store.selectFrame(store.currentId)"
            >
              重新读取
            </button>
          </div>
        </section>
      </div>
    </div>
  </AnalysisWorkspace>
</template>
