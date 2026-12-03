<!-- A toy generator. Only the slider is interactive.
     The guidelines go in the default slot. -->
<script setup>
import { computed, ref } from 'vue'
import scalaDays from '../../api/src/main/resources/scala-days-2026/talks.json'
import scalar from '../../api/src/main/resources/scalar-2026/talks.json'

const minutes = ref(30)

// mulberry32
const random = seed => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

// Deterministic: always the same order.
const next = random(42)
const shuffled = [...scalaDays, ...scalar]
  .map(talk => ({ talk, order: next() }))
  .sort((a, b) => a.order - b.order)
  .map(({ talk }) => talk)
const results = computed(() => shuffled.filter(talk => talk.durationSeconds <= minutes.value * 60).slice(0, 4))
</script>

<template>
  <div class="demo">
    <div class="guidelines"><slot /></div>
    <div @click.stop @keydown.stop>
      <!-- Blurring gives the keyboard back to the slides. -->
      <label class="minutes">
        At most {{ minutes }} min
        <input v-model.number="minutes" type="range" min="10" max="45" @pointerup="$event.target.blur()">
      </label>
      <div class="results">
        <div v-for="talk in results" :key="talk.id" class="result">
          <span class="title">{{ talk.title }}</span><span class="time">{{ Math.ceil(talk.durationSeconds / 60) }} min</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.demo { display: grid; grid-template-columns: 330px minmax(0, 1fr); gap: 24px; font-size: 20px; }
.guidelines :deep(ul) { grid-template-columns: 1fr; gap: 10px; }
.guidelines :deep(li) { font-size: 20px; }
.minutes { display: grid; grid-template-columns: auto 1fr; gap: 16px; align-items: center; margin-bottom: 14px; padding: 14px 16px; border-radius: 10px; background: var(--card); font-variant-numeric: tabular-nums; }
.minutes input { accent-color: var(--accent); }
.results { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
.result { display: flex; justify-content: space-between; gap: 16px; padding: 12px 16px; border-radius: 10px; background: var(--card); }
.title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.time { flex: none; color: var(--muted); font-variant-numeric: tabular-nums; }
</style>
