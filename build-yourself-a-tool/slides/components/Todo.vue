<template><div class="todo"><b>TODO</b><slot /></div></template>

<style scoped>
.todo { margin-bottom: 16px; padding: 14px 18px; border: 2px dashed currentColor; border-radius: 8px; background: var(--skipped-bg); color: var(--skipped-fg); font-size: 19px; }
.todo :deep(p) { margin: 0; }
</style>
