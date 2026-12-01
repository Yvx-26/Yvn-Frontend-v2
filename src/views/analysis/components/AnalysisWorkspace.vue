<script setup lang="ts">
import { onMounted } from 'vue'
import { useAnalysisStore } from '@/stores/analysis'
import { deviceLabel, isExample } from '@/domain/analysis/measurement'
import '../analysis.css'

const props = defineProps<{ library?: boolean; archive?: boolean }>()
const emit = defineEmits<{ 'select-device': [device: string] }>()
const store = useAnalysisStore()
// 记录页可以直接回看归档快照，其他页面共享同一个设备目录与分页游标。
onMounted(() => {
  if (!props.archive) store.initialize()
})
function chooseDevice(e: Event) {
  const device = (e.target as HTMLSelectElement).value
  void store.selectDevice(device)
  emit('select-device', device)
}
function chooseFrame(e: Event) {
  const value = (e.target as HTMLSelectElement).value
  void store.selectFrame(value ? Number(value) : null)
}
</script>
<template>
  <section class="analysis-page">
    <!-- 设备与记录选择只切换数据源，模型解析始终由用户手动触发。 -->
    <div v-if="!archive" class="an-source">
      <div class="an-controls">
        <label class="an-device-selector"
          >设备<select :value="store.device" @change="chooseDevice">
            <option v-if="!store.device" value="">选择设备</option>
            <option
              v-else-if="!isExample(store.device) && !store.devices.includes(store.device)"
              :value="store.device"
            >
              {{ deviceLabel(store.device) }}（当前链接）
            </option>
            <optgroup v-if="store.devices.length" label="上传设备">
              <option v-for="id in store.devices" :key="id" :value="id">
                {{ deviceLabel(id) }}
              </option>
            </optgroup>
            <optgroup label="V5 离线示例">
              <option value="v5:A">演示设备 A</option>
              <option value="v5:B">演示设备 B</option>
            </optgroup>
          </select></label
        >
        <label v-if="!library" class="an-record-selector"
          >当前记录<select :value="store.currentId ?? ''" @change="chooseFrame">
            <option value="">选择上传记录</option>
            <option v-for="r in store.rows" :key="r.id" :value="r.id">
              #{{ r.id }} · {{ r.phase }} · {{ r.time.replace('T', ' ') }}
            </option>
          </select></label
        >
        <!-- 对比页在同一选择栏补充参考记录，设备和主记录仍共用目录与读取逻辑。 -->
        <slot name="source-extra" />
        <button
          v-if="!library && store.next != null"
          :disabled="store.loadingRows"
          @click="store.loadRows()"
        >
          加载更早记录
        </button>
      </div>
      <span class="an-source-note"
        ><i :class="{ offline: isExample(store.device) }"></i
        >{{
          isExample(store.device) ? 'V5 离线样本 · 设备为演示分组' : '数据来源 · 设备上传记录'
        }}</span
      >
    </div>
    <div v-if="!archive && store.deviceError" class="an-notice">
      上传设备目录暂不可用 · {{ store.deviceError }}
      <button @click="store.loadDevices()" :disabled="store.loadingDevices">重试连接</button>
    </div>
    <div v-if="!archive && store.listError" class="an-notice">
      {{ store.listError }} <button @click="store.loadRows()">重试读取记录</button>
    </div>
    <slot v-if="library || archive || store.main" />
    <div v-else class="an-panel an-empty" role="status">
      <strong>{{
        store.busyFrame ? '正在读取波形' : store.frameError ? '波形读取失败' : '请选择一条上传记录'
      }}</strong>
      <p>{{ store.frameError || '选定设备与记录后即可查看波形。' }}</p>
      <button v-if="store.frameError" @click="store.selectFrame(store.currentId)">重新读取</button>
    </div>
    <div v-if="store.message" class="an-notice" role="status">{{ store.message }}</div>
  </section>
</template>
