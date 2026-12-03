<!-- tone: accent (solid red) or plain -->
<script setup>
defineProps({ tone: { type: String, default: 'plain' } })
</script>
<template><div class="slidev-layout statement" :class="tone"><slot /></div></template>

<style scoped>
.statement { display: flex; flex-direction: column; justify-content: center; }
.statement.accent { background: var(--accent); color: #fff; }
.statement :deep(h1) { margin: 0 0 20px; font-size: 48px; font-weight: 650; line-height: 1; }
.statement :deep(p) { font-size: 30px; }
.statement :deep(h2) { font-size: 38px; }
.statement :deep(.photo) { position: absolute; right: 64px; top: 50%; transform: translateY(-50%); width: 540px; border-radius: 10px; }
</style>
