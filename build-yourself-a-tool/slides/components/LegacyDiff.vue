<template>
  <svg viewBox="0 0 852 340" class="dg" role="img" aria-label="The forked legacy app and the rewrite both produce execution traces, which are compared in a diff.">
    <defs><marker id="ld" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" /></marker></defs>
    <g v-for="(app, i) in apps" :key="app.name" :transform="`translate(0 ${i * 190})`">
      <path d="M231 70 H326" class="arr" marker-end="url(#ld)" />
      <rect x="1" y="15" width="230" height="110" rx="10" />
      <text x="116" y="63" class="b">{{ app.name }}</text><text x="116" y="94" class="mute">{{ app.note }}</text>
      <rect x="330" y="1" width="210" height="138" rx="10" />
      <text x="435" y="30" class="mute">Trace</text>
      <rect v-for="(w, n) in app.lines" :key="n" x="350" :y="46 + n * 22" :width="w" height="12" rx="6" :class="n === 2 ? `odd${i}` : 'bar'" />
    </g>
    <path d="M540 70 C590 70 590 165 626 165" class="arr" marker-end="url(#ld)" />
    <path d="M540 260 C590 260 590 175 626 175" class="arr" marker-end="url(#ld)" />
    <rect x="630" y="115" width="221" height="110" rx="10" class="hot" />
    <text x="740" y="179" class="b w">Diff</text>
  </svg>
</template>

<script setup>
const apps = [
  { name: 'Legacy app', note: 'forked', lines: [150, 110, 160, 90] },
  { name: 'Rewrite', note: 'aims for parity', lines: [150, 110, 100, 90] },
]
</script>

<style scoped>
.dg rect.bar { fill: #cfcfc8; stroke: none; }
.dg rect.odd0 { fill: #f0aba5; stroke: none; }
.dg rect.odd1 { fill: #9fd9ad; stroke: none; }
</style>
