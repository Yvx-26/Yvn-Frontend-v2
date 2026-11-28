<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import type { AMapMapInstance } from '@/integrations/amap/types'
import type { CableLine } from '@/domain/map/types'
import { cableLineStyles } from '@/domain/map/lines'

const props = defineProps<{ map: AMapMapInstance; line: CableLine }>()
const maskId = useId()
const coordinates = computed(() =>
  [...props.line.devices].sort((a, b) => a.sequence - b.sequence).map((node) => node.coordinate),
)
const points = ref<{ x: number; y: number }[]>([])
const faultPoint = ref<{ x: number; y: number }>()
const path = computed(() =>
  points.value.map(({ x, y }, i) => `${i === 0 ? 'M' : 'L'}${x},${y}`).join(' '),
)

// 相机移动时重新投影节点；光带沿屏幕上的实际折线长度匀速流动。
watch(
  [() => props.map, coordinates],
  ([map, route], _, onCleanup) => {
    let frame = 0
    function project() {
      frame = 0
      points.value = route.map((coordinate) => map.lngLatToContainer(coordinate))
      faultPoint.value = props.line.fault && map.lngLatToContainer(props.line.fault.coordinate)
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(project)
    }
    const events = [
      'complete',
      'mapmove',
      'moveend',
      'zoomchange',
      'zoomend',
      'pitchchange',
      'rotatechange',
      'resize',
    ]
    events.forEach((event) => map.on(event, schedule))
    project()
    onCleanup(() => {
      cancelAnimationFrame(frame)
      events.forEach((event) => map.off(event, schedule))
    })
  },
  { immediate: true },
)
</script>

<template>
  <svg
    class="fault-route-glow"
    aria-hidden="true"
    :style="{ color: cableLineStyles[line.status].color }"
  >
    <defs>
      <mask :id="maskId" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
        <rect width="100%" height="100%" fill="white" />
        <circle v-for="(p, i) in points" :key="i" :cx="p.x" :cy="p.y" r="15" fill="black" />
        <circle v-if="faultPoint" :cx="faultPoint.x" :cy="faultPoint.y" r="14" fill="black" />
      </mask>
    </defs>
    <g
      v-if="points.length > 1"
      :mask="`url(#${maskId})`"
      fill="none"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path :d="path" class="fault-route-halo" />
      <path :d="path" pathLength="100" class="fault-route-trail" />
      <path :d="path" pathLength="100" class="fault-route-head" />
    </g>
  </svg>
</template>
