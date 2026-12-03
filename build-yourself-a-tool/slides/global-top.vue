<!-- The deck's own trace: one mark per slide, section starts are taller. -->
<script setup>
import { computed } from 'vue'
import { useNav } from '@slidev/client'

const { slides, currentPage } = useNav()
const layoutOf = s => s.meta?.slide?.frontmatter?.layout
const hidden = computed(() => currentPage.value === 1)
const onRed = computed(() => slides.value[currentPage.value - 1]?.meta?.slide?.frontmatter?.tone === "accent")
</script>

<template>
  <div v-if="!hidden" class="trace" :class="{ onRed }" aria-hidden="true">
    <i
      v-for="s in slides" :key="s.no"
      :class="{ past: s.no < currentPage, now: s.no === currentPage, start: layoutOf(s) === 'section' }"
    />
  </div>
</template>

<style scoped>
.trace { position: absolute; left: 64px; right: 64px; bottom: 20px; height: 14px; display: flex; gap: 4px; align-items: flex-end; pointer-events: none; }
.trace i { flex: 1; height: 5px; border-radius: 1px; background: #b8b8b1; }
.trace i.start { height: 12px; }
.trace i.past { background: #4d4d4d; }
.trace i.now { background: #c8242c; outline: 1px solid #fff; }
.onRed i { background: #ffffff66; }
.onRed i.past { background: #ffffffb3; }
.onRed i.now { background: #fff; outline: none; }
</style>
