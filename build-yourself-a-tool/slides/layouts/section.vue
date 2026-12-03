<!-- Slide content is replaced by the queue; current is the 1-based section. -->
<script setup>
defineProps({ current: { type: Number, required: true } })
</script>
<template><div class="slidev-layout section"><Queue :current="current" /></div></template>

<style scoped>
.section { display: flex; flex-direction: column; justify-content: center; }
</style>
