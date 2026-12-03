<template>
  <svg viewBox="0 0 852 120" class="dg" role="img" aria-label="Usage over time: mostly idle, with a few spikes.">
    <rect v-for="i in 60" :key="i" :x="(i - 1) * 14.2" :y="112 - h(i)" width="9" :height="h(i)" rx="2" :class="h(i) > 10 ? 'busy' : 'idle'" />
    <text x="852" y="22" class="mute end">Usage over time (sketch)</text>
  </svg>
</template>

<script setup>
// Made-up shape: idle, apart from these.
const spikes = { 9: 60, 10: 100, 11: 45, 31: 80, 32: 55 }
const h = i => spikes[i] ?? 4
</script>

<style scoped>
.dg { margin-bottom: 18px; }
.dg rect.busy { fill: var(--accent); stroke: none; }
.dg rect.idle { fill: var(--border); stroke: none; }
.dg text.end { text-anchor: end; font-size: 18px; }
</style>
