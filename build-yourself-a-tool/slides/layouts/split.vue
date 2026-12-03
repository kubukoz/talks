<template>
  <div class="slidev-layout split">
    <slot />
    <div class="cols">
      <div><slot name="left" /></div>
      <div><slot name="right" /></div>
    </div>
  </div>
</template>

<style scoped>
.split { display: flex; flex-direction: column; }
.cols { flex: 1; min-height: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 28px; }
.cols > div { min-width: 0; }
</style>
