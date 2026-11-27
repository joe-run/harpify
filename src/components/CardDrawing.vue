<script setup lang="ts">
import type { Card } from '../layout/card.ts'
defineProps<{ card: Card; guides: boolean }>()
</script>

<template>
  <svg class="card-drawing" :viewBox="`0 0 ${card.width} ${card.height}`" role="img"
    :aria-label="`${card.title}, card ${card.index} of ${card.total}`">
    <rect :width="card.width" :height="card.height" fill="white" />
    <template v-for="(shape, i) in card.shapes" :key="i">
      <line v-if="shape.kind === 'line' && (!shape.guide || guides)" :x1="shape.a.x" :x2="shape.b.x"
        :y1="shape.a.y" :y2="shape.b.y" :stroke="shape.ink" :stroke-width="shape.width"
        :stroke-dasharray="shape.dashed ? '1.25 1' : undefined" />
      <polygon v-else-if="shape.kind === 'polygon'" :points="shape.points.map(p => p.x + ',' + p.y).join(' ')"
        fill="none" :stroke="shape.ink" :stroke-width="shape.width" />
      <circle v-else-if="shape.kind === 'dot'" :cx="shape.at.x" :cy="shape.at.y" :r="shape.radius"
        :fill="shape.ink" :data-note="shape.id" />
      <text v-else-if="shape.kind === 'text'" :x="shape.at.x" :y="shape.at.y" :fill="shape.ink"
        :font-size="shape.size" :font-weight="shape.bold ? 700 : 400">{{ shape.text }}</text>
    </template>
  </svg>
</template>
