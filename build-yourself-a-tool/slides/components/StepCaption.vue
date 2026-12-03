<!-- Shows one caption per click, crossfading. -->
<script setup>
import { computed } from 'vue'
import { useSlideContext } from '@slidev/client'

const props = defineProps({ steps: { type: Array, required: true } })
const { $clicks } = useSlideContext()
const current = computed(() => props.steps[Math.min($clicks.value ?? $clicks, props.steps.length - 1)])
</script>

<template>
  <div class="stack">
    <Transition name="fade">
      <div :key="current" class="caption">{{ current }}</div>
    </Transition>
  </div>
</template>

<style scoped>
.stack { display: grid; margin-top: 18px; }
.stack > * { grid-area: 1 / 1; }
.caption { font-size: 24px; line-height: 1.3; text-wrap: balance; }
</style>
