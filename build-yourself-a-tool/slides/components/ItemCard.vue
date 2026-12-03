<!-- An example playlist item. The logo comes from the API's resources. -->
<script setup>
import circe from '../../api/src/main/resources/ads/logos/circe.png'

const props = defineProps({ kind: { type: String, required: true } })
const item = {
  talk: { image: '/scala-typescript-synergy.jpg', title: 'Scala and TypeScript Synergy', by: 'Mihaela Gheorghe-Roman' },
  ad: { image: circe, title: 'circe', by: 'Ad' },
}[props.kind]
</script>

<template>
  <div class="card" :class="kind">
    <span class="image"><img :src="item.image" alt=""></span>
    <div><b>{{ item.title }}</b><br>{{ item.by }}</div>
  </div>
</template>

<style scoped>
.card { display: grid; grid-template-columns: 120px 1fr; gap: 16px; align-items: center; margin-bottom: 14px; padding: 14px; border-radius: 10px; background: var(--card); font-size: 18px; line-height: 1.3; transition: opacity var(--slidev-transition-duration) ease; }
.card b { font-weight: 650; font-size: 20px; }
.image { display: block; aspect-ratio: 16 / 9; overflow: hidden; border-radius: 6px; background: #f6f4f0; }
.image img { display: block; width: 100%; height: 100%; object-fit: cover; }
.ad .image { padding: 8px; }
.ad .image img { object-fit: contain; }
</style>
