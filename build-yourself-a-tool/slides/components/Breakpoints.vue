<!-- Attempts at using a debugger, revealed one by one. -->
<script setup>
const attempts = [
  { condition: 'no condition', result: 'Stops at every position' },
  { condition: 'history.size == 50', result: 'Stops once. What about the other 49?' },
  { condition: 'candidates.exists(isMine)', result: "That's one rule. There are 5 more" },
]
</script>

<template>
  <div class="attempts">
    <div v-for="a in attempts" :key="a.condition" v-click class="attempt">
      <code>{{ a.condition }}</code>
      <div>{{ a.result }}</div>
    </div>
  </div>
</template>

<style scoped>
.attempts { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; margin: 16px 0; }
.attempt { padding: 14px 16px; border-radius: 10px; background: var(--card); font-size: 20px; line-height: 1.3; }
.attempt code { display: block; width: fit-content; margin-bottom: 8px; padding: 2px 6px; border-radius: 4px; background: var(--chip); font-family: var(--mono); font-size: 14.5px; white-space: nowrap; }
</style>
