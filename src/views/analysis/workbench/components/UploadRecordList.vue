<script setup lang="ts">
import { useAnalysisStore } from '@/stores/analysis'
import { distanceText, faultName, waveKey } from '@/domain/analysis/measurement'

const store = useAnalysisStore()
defineEmits<{ select: [id: number] }>()
// 列表只负责选帧，解析标记同时匹配设备与帧号；记录较少时保持正常行高。
function analyzed(id: number) {
  return Boolean(store.predictions[waveKey({ device: store.device, id })])
}
</script>

<template>
  <aside class="an-panel aw-records" aria-label="上传记录列表">
    <header class="an-head">
      <h3>上传记录</h3>
      <small>{{ store.rows.length }} 条</small>
    </header>
    <div class="an-files">
      <p v-if="!store.rows.length" class="an-pad an-muted" role="status">
        {{
          store.loadingRows || store.loadingDevices ? '正在读取上传记录…' : '当前设备暂无上传记录'
        }}
      </p>
      <button
        v-for="row in store.rows"
        :key="row.id"
        type="button"
        class="an-file"
        :aria-pressed="row.id === store.currentId"
        @click="$emit('select', row.id)"
      >
        <span
          ><b>#{{ row.id }}</b
          ><small>{{ analyzed(row.id) ? '已解析' : '待解析' }}</small></span
        >
        <span
          >{{ row.time.replace('T', ' ') }}<em>{{ row.phase }}</em></span
        >
      </button>
    </div>
    <button
      v-if="store.next != null"
      type="button"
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
  </aside>
</template>
