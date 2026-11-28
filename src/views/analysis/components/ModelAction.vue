<script setup lang="ts">
import { computed } from 'vue'
import { useAnalysisStore } from '@/stores/analysis'
import { isExample, waveKey, type AnalysisWave } from '@/domain/analysis/measurement'
const props = defineProps<{ wave: AnalysisWave; label?: string }>()
const store = useAnalysisStore()
// 离线示例可以显式回放验证结果，线上帧在模型接入前仍可人工测距。
const key = computed(() => waveKey(props.wave))
</script>
<template>
  <button
    v-if="isExample(wave.device)"
    class="an-primary"
    :disabled="store.running[key] || !!store.predictions[key]"
    @click="store.analyze(wave)"
  >
    {{ store.running[key] ? '解析中…' : store.predictions[key] ? '已解析' : label || '开始解析' }}
  </button>
  <span v-else class="an-muted">EchoNet 模型服务待接入</span>
</template>
