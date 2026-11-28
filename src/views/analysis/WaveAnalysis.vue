<script setup lang="ts">
import { useAnalysisStore } from '@/stores/analysis'
import { watch } from 'vue'
import { useRoute } from 'vue-router'
import { distanceText, faultName, statusNames, waveKey } from '@/domain/analysis/measurement'
import AnalysisWorkspace from './components/AnalysisWorkspace.vue'
import ModelAction from './components/ModelAction.vue'
import WavePanel from './components/WavePanel.vue'
const store = useAnalysisStore()
const route = useRoute()
// 地图链接携带设备与确切帧号，历史帧也可直接读取；进入页面只预览原始波形。
watch(
  () => [route.query.device, route.query.frame],
  ([device, frame]) => {
    const id = Number(frame)
    if (
      typeof device !== 'string' ||
      !/^(live:.+|v5:[AB])$/.test(device) ||
      typeof frame !== 'string' ||
      !Number.isSafeInteger(id) ||
      id <= 0
    )
      return
    if (store.device !== device) void store.selectDevice(device)
    void store.selectFrame(id)
  },
  { immediate: true },
)
// 已解析标记同时匹配设备和帧号，翻看其他帧时不带入上一条的模型结果。
function analyzed(id: number) {
  return !!store.predictions[waveKey({ device: store.device, id })]
}
</script>
<template>
  <AnalysisWorkspace library class="an-library-page">
    <div class="an-library">
      <section class="an-panel">
        <header class="an-head">
          <h3>上传记录</h3>
          <small>已加载 {{ store.rows.length }} 条</small>
        </header>
        <div class="an-files">
          <p v-if="!store.rows.length" class="an-pad an-muted">
            {{
              store.loadingRows || store.loadingDevices
                ? '正在读取上传记录…'
                : '当前设备暂无上传记录'
            }}
          </p>
          <button
            v-for="row in store.rows"
            :key="row.id"
            class="an-file"
            :aria-pressed="row.id === store.currentId"
            @click="store.selectFrame(row.id)"
          >
            <span
              ><b>#{{ row.id }}</b
              ><small>{{ analyzed(row.id) ? '已解析' : '待解析' }}</small></span
            ><span
              >{{ row.time.replace('T', ' ') }} <em>{{ row.phase }}</em></span
            >
          </button>
        </div>
        <button
          v-if="store.next != null"
          class="an-more"
          :disabled="store.loadingRows"
          @click="store.loadRows()"
        >
          加载更早记录
        </button>
        <dl v-if="store.main" class="an-upload-summary">
          <div>
            <dt>设备上报</dt>
            <dd>{{ faultName(store.main.wave.reported) }}</dd>
          </div>
          <div>
            <dt>上报距离</dt>
            <dd>{{ distanceText(store.main.wave.reportedDistance) }}</dd>
          </div>
        </dl>
      </section>
      <!-- 预览先展示原始波形；收到明确的解析操作后才展示分类、距离和模型落点。 -->
      <WavePanel v-if="store.main" :entry="store.main" :title="'波形预览 · #' + store.main.wave.id">
        <div v-if="store.main.prediction" class="an-summary">
          <span
            >模型分类 <b>{{ faultName(store.main.prediction.class) }}</b></span
          ><span
            >故障距离 <b>{{ distanceText(store.main.prediction.distance_m) }}</b></span
          ><span class="an-pill">{{ statusNames[store.main.prediction.status] }}</span
          ><span v-if="store.main.prediction.within_calibration_fit_range === false" class="an-warn"
            >标定范围外</span
          >
        </div>
        <div class="an-foot">
          <span
            >{{ store.main.wave.samples.length }} 点 ·
            {{ store.main.prediction ? 'EchoNet V5 / 第 83 轮' : '原始波形' }}</span
          >
          <div class="an-controls">
            <ModelAction
              v-if="!store.predictions[waveKey(store.main.wave)]"
              :wave="store.main.wave"
            />
            <button v-else @click="store.save('模型解析')">保存解析</button
            ><RouterLink to="/analysis/ranging">行波测距</RouterLink
            ><RouterLink v-if="store.main.prediction" to="/analysis/diagnosis">查看研判</RouterLink>
          </div>
        </div>
      </WavePanel>
      <section v-else class="an-panel">
        <header class="an-head"><h3>波形预览</h3></header>
        <div class="an-empty an-preview-idle" role="status">
          <strong>{{
            store.busyFrame
              ? '正在读取波形'
              : store.frameError
                ? '波形读取失败'
                : '请选择一条上传记录'
          }}</strong>
          <p>{{ store.frameError || '选中后可预览原始波形，再开始解析。' }}</p>
          <button v-if="store.frameError" @click="store.selectFrame(store.currentId)">
            重新读取
          </button>
        </div>
      </section>
    </div>
  </AnalysisWorkspace>
</template>
