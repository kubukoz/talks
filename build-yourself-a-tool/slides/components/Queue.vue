<!-- The talk as a playlist. current: 1-based section being played. -->
<script setup>
defineProps({ current: { type: Number, required: true } })
const sections = ['The why', 'The how', 'Tips & tricks']
</script>

<template>
  <div class="queue">
    <div
      v-for="(name, i) in sections" :key="name" class="row"
      :class="{ played: i + 1 < current, playing: i + 1 === current }"
    >
      <span class="index">{{ i + 1 }}</span>
      <span class="name">{{ name }}</span>
      <span v-if="i + 1 < current" class="state">Played</span>
      <span v-else-if="i + 1 === current" class="state">Now playing</span>
    </div>
  </div>
</template>

<style scoped>
.queue { display: grid; gap: 12px; }
.row { display: grid; grid-template-columns: 48px 1fr auto; align-items: center; padding: 18px 28px; border-radius: 10px; background: var(--card); font-size: 34px; font-weight: 600; }
.index { color: var(--muted); font-weight: 400; font-variant-numeric: tabular-nums; }
.state { padding: 4px 12px; border-radius: 999px; font-size: 18px; }
.played .name { color: var(--muted); }
.played .state { background: var(--applied-bg); color: var(--applied-fg); }
.playing { background: var(--accent); color: #fff; }
.playing .index { color: #fff; }
.playing .state { border: 1px solid #fff; }
</style>
