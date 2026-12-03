<!-- What users see vs. what's below the surface. Checkmark and X are revealed on click. -->
<template>
  <svg viewBox="0 0 852 385" class="iceberg" role="img" aria-label="An iceberg. Above the water: the experience users are (not) paying for. Below: where the data is stored, which service has it, what you did to it.">
    <rect y="130" width="852" height="255" rx="10" class="water" />
    <path d="M150 130 L235 78 L270 40 L312 12 L352 58 L402 82 L470 130 Z" class="tip" />
    <path d="M150 130 H470 L512 188 L478 262 L420 318 L318 376 L212 330 L150 268 L112 196 Z" class="body" />
    <line x1="0" y1="130" x2="852" y2="130" class="surface" />

    <text x="312" y="103" class="mid strong">Playlist</text>
    <text x="312" y="190" class="mid">Where your data is stored</text>
    <text x="312" y="242" class="mid">Which service has it</text>
    <text x="312" y="294" class="mid">What you did to it</text>

    <text x="546" y="72">The experience the users</text>
    <text x="546" y="100">are (not) paying for</text>

    <g v-click>
      <rect x="546" y="165" width="294" height="64" rx="10" class="good" />
      <path d="M568 198 L576 206 L592 189" class="mark good-mark" />
      <text x="606" y="204" class="good-text">Users don't see it</text>
    </g>
    <g v-click>
      <rect x="546" y="247" width="294" height="64" rx="10" class="bad" />
      <path d="M570 270 L588 288 M588 270 L570 288" class="mark bad-mark" />
      <text x="606" y="286" class="bad-text">We don't see it either</text>
    </g>
  </svg>
</template>

<style scoped>
.iceberg { display: block; width: 100%; }
.water { fill: #b9cdf0; }
.surface { stroke: #1d4ed8; stroke-width: 3; }
.tip { fill: #fff; }
.body { fill: #e9f0fc; }
text { fill: var(--fg); font-size: 21px; }
.mid { text-anchor: middle; }
.strong { font-size: 24px; font-weight: 650; }
.mark { fill: none; stroke-width: 4; stroke-linecap: round; stroke-linejoin: round; }
.good-mark { stroke: var(--applied-fg); }
.bad-mark { stroke: #a1160f; }
.good { fill: var(--applied-bg); }
.good-text { fill: var(--applied-fg); }
.bad { fill: #f8cdca; }
.bad-text { fill: #a1160f; }
</style>
