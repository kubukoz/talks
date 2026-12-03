<template>
  <svg viewBox="0 0 852 300" class="dg" role="img" aria-label="A line of commits with some abandoned branches. Deployment comes last, after the ideas are validated.">
    <defs><marker id="cl" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" /></marker></defs>
    <path d="M60 170 H626" class="arr" marker-end="url(#cl)" />
    <path v-for="x in [160, 400]" :key="x" :d="`M${x} 170 C${x + 45} 170 ${x + 25} 90 ${x + 85} 90`" class="arr dead" />
    <circle v-for="x in [60, 160, 260, 400, 520]" :key="x" :cx="x" cy="170" r="13" class="commit" />
    <path v-for="x in [245, 485]" :key="x" :d="`M${x - 10} 80 l20 20 m0 -20 l-20 20`" class="x" />
    <text x="60" y="218" class="label">Start small</text>
    <text x="330" y="218" class="label">Commit often</text>
    <text x="365" y="56" class="mute">You won't like every idea</text>
    <rect x="630" y="115" width="221" height="110" rx="10" class="later" />
    <text x="740" y="163" class="b">Deploy</text><text x="740" y="194" class="mute">once validated</text>
  </svg>
</template>

<style scoped>
.commit { fill: var(--accent); }
.dead { stroke: var(--border) !important; stroke-dasharray: 6 5; }
.x { fill: none; stroke: var(--muted); stroke-width: 4; stroke-linecap: round; }
</style>
