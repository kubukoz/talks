<template>
  <svg viewBox="0 0 852 340" class="diagram" role="img" aria-label="Core logic returns a trace. The main API keeps only the items, the preview API keeps everything.">
    <defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" /></marker></defs>
    <g class="arrow"><path d="M290 170 C360 170 360 75 438 75" /><path d="M290 170 C360 170 360 265 438 265" /></g>
    <rect x="1" y="105" width="288" height="130" rx="10" class="core" />
    <text x="145" y="163" class="big white">Core logic</text><text x="145" y="197" class="white">returns a full trace</text>
    <rect x="442" y="15" width="408" height="120" rx="10" /><text x="646" y="68" class="big">Main API</text><text x="646" y="102">keeps only the items</text>
    <rect x="442" y="205" width="408" height="120" rx="10" /><text x="646" y="258" class="big">Preview API</text><text x="646" y="292">keeps everything</text>
  </svg>
</template>

<style scoped>
.diagram { width: 100%; }
rect { fill: var(--card); stroke: var(--border); }
rect.core { fill: var(--accent); stroke: none; }
text { fill: var(--fg); font-size: 22px; text-anchor: middle; }
text.big { font-size: 28px; font-weight: 650; }
text.white { fill: #fff; }
.arrow path { fill: none; stroke: var(--fg); stroke-width: 2.5; marker-end: url(#arr); }
marker path { fill: var(--fg); }
</style>
