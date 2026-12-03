<!-- The routes are the ones in web/src/bff/routes.ts. -->
<template>
  <svg viewBox="0 0 852 310" class="dg" role="img" aria-label="The frontend talks to a thin backend, which passes API calls through and reads the data catalog, read-only.">
    <defs><marker id="fe" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" /></marker></defs>
    <path d="M170 135 H236" class="arr" marker-end="url(#fe)" />
    <path d="M550 135 C600 135 600 60 636 60" class="arr" marker-end="url(#fe)" />
    <path d="M550 135 C600 135 600 210 636 210" class="arr" marker-end="url(#fe)" />

    <rect x="1" y="85" width="169" height="100" rx="10" /><text x="85" y="143" class="b">Frontend</text>

    <rect x="240" y="10" width="310" height="250" rx="10" class="hot" />
    <text x="395" y="52" class="b w">Thin backend</text>
    <text x="395" y="102" class="w code">GET /bff/items</text>
    <text x="395" y="128" class="w small">for picking a history</text>
    <text x="395" y="186" class="w code">GET /bff/items/:id/preview</text>
    <text x="395" y="212" class="w small">for hover cards</text>

    <rect x="640" y="10" width="211" height="100" rx="10" />
    <text x="745" y="52" class="b">API</text><text x="745" y="84" class="code">/api/*</text>
    <rect x="640" y="150" width="211" height="120" rx="10" />
    <text x="745" y="188" class="b">Data catalog</text><text x="745" y="217" class="mute">talks and ads</text>
    <text x="745" y="248" class="label">read-only!</text>

    <path d="M262 286 l14 14 m0 -14 l-14 14" class="x" />
    <text x="288" y="300" class="start mute">No longer just static files</text>
  </svg>
</template>

<style scoped>
.dg text.code { font-family: var(--mono); font-size: 17px; font-weight: 700; }
.dg text.small { font-size: 18px; }
.x { fill: none; stroke: #a1160f; stroke-width: 4; stroke-linecap: round; }
</style>
