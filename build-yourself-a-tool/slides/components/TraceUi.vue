<!-- The preview UI, simplified. Real data: seed 3, default rules, position 9.
     stage 1: the item; 2: rules; 3: attributes, context, rejected items and logs. -->
<script setup>
defineProps({ stage: { type: Number, default: 1 } })
const rules = [
  { name: 'No repeats', outcome: 'applied', before: 74, after: 70, attribute: 'id', context: 'alreadyPlayed: 8', rejected: 4 },
  { name: 'Female speaker: 1 in every 5', outcome: 'applied', before: 70, after: 10, attribute: 'speaker', context: 'windowSize: 4', rejected: 60, log: 'None of the last 4 talks has a female speaker, so this one must' },
  { name: 'Speaker from PL: every 3', outcome: 'applied', before: 10, after: 8, attribute: 'speaker', context: 'distance: 2', rejected: 2 },
  { name: 'At most 35 min', outcome: 'applied', before: 8, after: 7, attribute: 'duration', rejected: 'Future of Programming' },
]
</script>

<template>
  <div class="ui">
    <div class="item">
      <img src="/scala-typescript-synergy.jpg" alt="">
      <div><b>Scala and TypeScript Synergy</b><br>Mihaela Gheorghe-Roman<br><span class="muted">picked from 7</span></div>
    </div>
    <div v-for="r in stage > 1 ? rules : []" :key="r.name" class="rule">
      <div class="line">
        <span class="name">{{ r.name }}</span>
        <span class="count">{{ r.before }}→{{ r.after }}</span>
        <span class="outcome" :class="r.outcome">{{ r.outcome }}</span>
      </div>
      <template v-if="stage > 2">
        <div class="details">
          <span class="attribute">{{ r.attribute }}</span>
          <span v-if="r.context" class="context">{{ r.context }}</span>
          <span class="rejected">rejected: {{ r.rejected }}</span>
        </div>
        <div v-if="r.log" class="log">{{ r.log }}</div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.ui { padding: 14px; border-radius: 10px; background: var(--card); border: 1px solid var(--border); font-size: 16px; line-height: 1.35; }
.item { display: grid; grid-template-columns: 96px 1fr; gap: 12px; align-items: center; }
.item b { font-size: 18px; white-space: nowrap; letter-spacing: -0.01em; }
.item img { width: 100%; aspect-ratio: 16 / 9; object-fit: cover; border-radius: 6px; }
.muted { color: var(--muted); }
.rule { margin-top: 6px; padding-top: 6px; border-top: 1px solid var(--chip); }
.line { display: grid; grid-template-columns: 1fr auto 78px; gap: 10px; align-items: center; }
.count { font-variant-numeric: tabular-nums; }
.outcome { padding: 1px 0; border-radius: 999px; text-align: center; font-size: 14px; background: var(--chip); }
.outcome.applied { background: var(--applied-bg); color: var(--applied-fg); }
.details { display: flex; gap: 8px; align-items: center; margin-top: 2px; }
.context { font-family: var(--mono); font-size: 13px; color: var(--muted); }
.rejected { margin-left: auto; padding: 0 8px; border-radius: 4px; background: #f8cdca; color: #a1160f; font-size: 14px; white-space: nowrap; }
.attribute { padding: 0 7px; border-radius: 4px; background: var(--chip); font-size: 14px; }
.log { margin-top: 3px; font-size: 14px; color: var(--muted); }
</style>
