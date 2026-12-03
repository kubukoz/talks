<template>
  <div class="usage">
    <div class="top">
      <div class="range">
        1 day
        <svg viewBox="0 0 12 8" aria-hidden="true"><path d="M1 1.5l5 5 5-5" /></svg>
      </div>
    </div>
    <svg viewBox="0 0 852 112" class="dg" role="img" aria-label="Usage over one day: mostly idle, with a few spikes of up to 10 calls.">
      <text x="0" y="18" class="start mute">10 calls</text>
      <line x1="86" y1="12" x2="852" y2="12" class="grid" />
      <rect v-for="i in 60" :key="i" :x="(i - 1) * 14.3" :y="112 - h(i)" width="9" :height="h(i)" rx="2" :class="h(i) > 10 ? 'busy' : 'idle'" />
    </svg>
  </div>
</template>

<script setup>
// Made-up shape: idle, apart from these.
const spikes = { 9: 60, 10: 100, 11: 45, 31: 80, 32: 55 }
const h = i => spikes[i] ?? 4
</script>

<style scoped>
.usage { margin-bottom: 18px; }
.top { display: flex; justify-content: flex-end; align-items: center; margin-bottom: 4px; font-size: 20px; }
.range { display: flex; align-items: center; gap: 10px; padding: 4px 14px; border: 1px solid var(--border); border-radius: 8px; background: var(--card); font-size: 18px; }
.range svg { width: 12px; fill: none; stroke: var(--muted); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.dg text.mute { font-size: 18px; }
.grid { stroke: var(--muted); stroke-width: 1.5; stroke-dasharray: 2 5; }
.dg rect.busy { fill: var(--accent); stroke: none; }
.dg rect.idle { fill: var(--border); stroke: none; }
</style>
