<template>
  <svg viewBox="0 0 852 340" class="diagram" role="img" aria-label="Will others use it? Yes: JS or TS. Scala.js? Probably not, because native frameworks have better developer experience and a wider UI ecosystem. No, but I like the Web platform: also JS or TS. No: a desktop app, in Swift or maybe Flutter.">
    <defs><marker id="choice-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" /></marker></defs>

    <g class="arrow">
      <path d="M232 170 C290 170 290 70 350 70" />
      <path d="M232 170 H427 Q457 170 457 140 V120" />
      <path d="M232 170 C290 170 290 270 350 270" />
    </g>
    <path d="M560 70 H592" class="aside" />

    <rect x="1" y="110" width="231" height="120" rx="10" class="question" />
    <text x="116" y="164" class="big white">Will others</text>
    <text x="116" y="196" class="big white">use it?</text>

    <text x="274" y="92" class="label">Yes</text>
    <text x="306" y="198" class="label left">No, but I like the Web platform</text>
    <text x="276" y="268" class="label">No</text>

    <rect x="354" y="25" width="206" height="90" rx="10" />
    <text x="457" y="64" class="big">JavaScript /</text>
    <text x="457" y="96" class="big">TypeScript</text>

    <rect x="354" y="225" width="497" height="90" rx="10" />
    <text x="602" y="265" class="big">A desktop app</text>
    <text x="602" y="295">Swift, maybe Flutter?</text>

    <rect x="593" y="1" width="258" height="138" rx="10" class="note" />
    <text x="613" y="32" class="left strong">Scala.js?</text>
    <text x="613" y="59" class="left">I probably wouldn't:</text>
    <text x="613" y="91" class="left small">JS/TS has better developer</text>
    <text x="613" y="113" class="left small">experience, more UI libraries</text>
  </svg>
</template>

<style scoped>
.diagram { display: block; width: 100%; }
rect { fill: var(--card); stroke: var(--border); }
rect.question { fill: var(--accent); stroke: none; }
rect.note { fill: none; stroke: var(--muted); stroke-dasharray: 6 5; }
text { fill: var(--fg); font-size: 20px; text-anchor: middle; }
.big { font-size: 26px; font-weight: 650; }
.white { fill: #fff; }
.label { font-weight: 650; fill: var(--accent); }
.left { text-anchor: start; }
.strong { font-weight: 650; }
.small { font-size: 16.5px; fill: var(--muted); }
.arrow path { fill: none; stroke: var(--fg); stroke-width: 2.5; marker-end: url(#choice-arrow); }
.aside { fill: none; stroke: var(--muted); stroke-width: 2; stroke-dasharray: 6 5; }
marker path { fill: var(--fg); }
</style>
