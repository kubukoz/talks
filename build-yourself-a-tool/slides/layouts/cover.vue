<template><div class="slidev-layout cover"><slot /></div></template>

<style scoped>
.cover { display: flex; flex-direction: column; justify-content: flex-end; background: var(--accent); color: #fff; }
.cover :deep(h1) { margin: auto 0; font-size: 60px; font-weight: 650; line-height: 1.1; letter-spacing: -0.02em; }
.cover :deep(h3) { margin: 0; font-size: 24px; font-weight: 650; }
.cover :deep(h4) { margin: 2px 0 0; font-size: 24px; font-weight: 400; }
.cover :deep(.qr) { position: absolute; right: 64px; bottom: 56px; width: 190px; padding: 6px; border-radius: 10px; background: #fff; }
</style>
