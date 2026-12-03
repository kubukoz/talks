<!-- An IDE's breakpoint popup. Place it right after a code block whose second to last line is the breakpoint.
     Each click (1-3) changes the condition. -->
<script setup>
import { computed } from 'vue'
import { useSlideContext } from '@slidev/client'

const attempts = [
  { condition: '', result: 'Stops N times' },
  { condition: 'history.size == 50', result: 'What if you want to go back to item 39 again?' },
  { condition: 'candidates.exists(isMine)', result: 'What about other types of rules used?' },
]
// Same colors as the code block (github-light).
const tokens = code => code.split(/(==|\b\d+\b)/).map(text => ({
  text,
  color: text === '==' ? '#d73a49' : /^\d+$/.test(text) ? '#005cc5' : '#24292e',
}))
const { $clicks } = useSlideContext()
const clicks = computed(() => $clicks.value ?? $clicks)
const current = computed(() => attempts[Math.min(Math.max(clicks.value, 1), attempts.length) - 1])
</script>

<template>
  <div class="row" :class="{ hidden: clicks < 1 }">
    <div class="popup">
      <div class="title">RuleEngine.scala:273</div>
      <div class="option"><span class="box on" />Enabled</div>
      <div class="option"><span class="box" :class="{ on: current.condition }" />Condition:</div>
      <div class="stack">
        <Transition name="fade">
          <div :key="current.condition" class="input" :class="{ empty: !current.condition }"><span v-for="(t, i) in tokens(current.condition || '\u00a0')" :key="i" :style="{ color: t.color }">{{ t.text }}</span></div>
        </Transition>
      </div>
    </div>
    <div class="stack">
      <Transition name="fade">
        <div :key="current.result" class="result">{{ current.result }}</div>
      </Transition>
    </div>
  </div>
</template>

<style scoped>
.row { position: relative; z-index: 1; display: grid; grid-template-columns: 440px 1fr; gap: 32px; align-items: center; margin: -38px 0 18px; transition: opacity var(--slidev-transition-duration) ease; }
.row.hidden { opacity: 0; visibility: visible; }
.popup { position: relative; padding: 12px 18px 16px; border: 1px solid var(--border); border-radius: 8px; background: #fff; box-shadow: 0 8px 24px rgba(0, 0, 0, 0.2); font-size: 18px; line-height: 1.3; }
.popup::before { content: ''; position: absolute; left: 3px; top: -7px; width: 13px; height: 13px; border: 1px solid var(--border); border-right: 0; border-bottom: 0; background: #fff; transform: rotate(45deg); }
.stack { display: grid; align-items: center; }
.stack > * { grid-area: 1 / 1; }
.title { margin-bottom: 8px; font-weight: 650; }
.option { display: flex; align-items: center; gap: 10px; margin-bottom: 6px; }
.box { width: 16px; height: 16px; border: 1px solid var(--border); border-radius: 3px; transition: background-color var(--slidev-transition-duration) ease; }
.box.on { border-color: var(--accent); background: var(--accent) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M3 8l4 4 6-8' fill='none' stroke='white' stroke-width='2.5'/%3E%3C/svg%3E"); }
.input { margin-left: 26px; padding: 4px 10px; border: 1px solid var(--border); border-radius: 4px; font-family: var(--mono); font-size: 17px; white-space: pre; }
.input:not(.empty) { border-color: #1d4ed8; box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.35); }
.input.empty { background: var(--chip); }
.result { font-size: 28px; font-weight: 650; line-height: 1.25; }
</style>
