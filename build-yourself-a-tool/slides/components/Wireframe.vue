<!-- A skeleton of a preview frontend: inputs on the left, outputs on the right, one with its trace expanded.
     The outlined rule and trace line are cross-linked. -->
<script setup>
// Widths of fake text.
const rules = [[120, 70], [90, 110], [140, 50], [100, 80]]
const trace = [[130, 'ok'], [190, 'ok'], [110, 'off'], [160, 'ok']]
</script>

<template>
  <svg viewBox="0 0 852 384" class="wireframe" role="img" aria-label="Wireframe of a frontend: an editor for inputs on the left, outputs with an expanded execution trace on the right.">
    <rect x="1" y="1" width="850" height="382" rx="12" class="window" />
    <path d="M1 45 V13 A12 12 0 0 1 13 1 H839 A12 12 0 0 1 851 13 V45 Z" class="bar" />
    <circle v-for="x in [24, 44, 64]" :key="x" :cx="x" cy="23" r="6" class="text" />
    <rect x="96" y="13" width="660" height="20" rx="10" class="window" />
    <rect x="108" y="19" width="260" height="8" rx="4" class="text" />

    <text x="24" y="76">Inputs</text>
    <g v-for="([a, b], i) in rules" :key="i" :transform="`translate(24 ${90 + i * 55})`">
      <rect width="266" height="46" rx="8" class="field" :class="{ linked: i === 1 }" />
      <rect x="14" y="12" :width="a" height="9" rx="4.5" class="text dark" />
      <rect x="14" y="27" :width="b" height="8" rx="4" class="text" />
      <rect x="226" y="15" width="28" height="16" rx="8" :class="i === 2 ? 'text' : 'toggle'" />
      <circle :cx="i === 2 ? 234 : 246" cy="23" r="6" class="knob" />
    </g>
    <rect x="24" y="318" width="266" height="44" rx="8" class="button" />
    <rect x="112" y="335" width="90" height="10" rx="5" class="knob" />

    <line x1="314" y1="45" x2="314" y2="383" class="divider" />

    <text x="338" y="76">Outputs</text>
    <g v-for="y in [90, 310]" :key="y" :transform="`translate(338 ${y})`">
      <rect width="490" height="54" rx="8" class="field" />
      <rect x="10" y="8" width="66" height="38" rx="5" class="image" />
      <rect x="90" y="14" :width="y === 90 ? 210 : 170" height="10" rx="5" class="text dark" />
      <rect x="90" y="32" :width="y === 90 ? 120 : 140" height="8" rx="4" class="text" />
    </g>
    <path d="M804 112 l8 8 8 -8" transform="translate(-12 0)" class="chevron" />
    <path d="M804 333 l8 8 8 -8" transform="translate(-12 0) rotate(-90 812 337)" class="chevron" />

    <text x="362" y="172">Execution trace</text>
    <g v-for="([w, kind], i) in trace" :key="i" :transform="`translate(362 ${182 + i * 30})`">
      <rect width="466" height="26" rx="6" class="field" :class="{ linked: i === 1 }" />
      <rect x="12" y="9" :width="w" height="8" rx="4" class="text dark" />
      <rect x="320" y="9" width="46" height="8" rx="4" class="text" />
      <rect x="386" y="5" width="66" height="16" rx="8" :class="kind" />
    </g>

    <path d="M290 168 C316 168 336 225 360 225" class="link" />
  </svg>
</template>

<style scoped>
.wireframe { display: block; width: 100%; }
.window { fill: var(--card); stroke: var(--border); }
.bar { fill: var(--chip); }
.divider { stroke: var(--chip); stroke-width: 2; }
.field { fill: #f4f4f1; stroke: var(--chip); }
.field.linked { fill: #fdeeee; stroke: var(--accent); stroke-width: 2; }
.text { fill: #cfcfc8; }
.text.dark { fill: #a5a59d; }
.image { fill: #cfcfc8; }
.knob { fill: #fff; }
.toggle, .button { fill: var(--accent); }
.ok { fill: #8fd0a0; }
.off { fill: #cfcfc8; }
.chevron { fill: none; stroke: #a5a59d; stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
.link { fill: none; stroke: var(--accent); stroke-width: 2; stroke-dasharray: 5 4; }
text { fill: var(--muted); font-size: 18px; font-weight: 600; }
</style>
