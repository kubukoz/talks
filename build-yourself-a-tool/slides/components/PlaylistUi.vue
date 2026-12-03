<!-- The end-user UI, simplified, with a pointer to what's missing (revealed on click).
     Items copied from a real run (seed 3, default rules), reordered: the ad was second. Images come from the API's resources. -->
<script setup>
import bytecode from '../../api/src/main/resources/scala-days-2026/thumbnails/gYHLihItvnI.jpg'
import circe from '../../api/src/main/resources/ads/logos/circe.png'
import migration from '../../api/src/main/resources/scalar-2026/thumbnails/hhmNxNi0unE.jpg'

const items = [
  { image: bytecode, title: 'Optimizing Scala bytecode for fun and profit', by: 'Solal Pirelli' },
  { image: migration, title: 'Migration Without Tears: 2,000 Projects, One New LTS', by: 'Wojciech Mazur' },
  { image: circe, ad: true, title: 'circe', by: 'Yet another JSON library for Scala' },
]
</script>

<template>
  <div class="wrap">
    <div class="playlist">
      <div v-for="(item, i) in items" :key="item.title" class="item">
        <span class="index">{{ i + 1 }}</span>
        <span class="image" :class="{ logo: item.ad }"><img :src="item.image" alt=""></span>
        <div>
          <b><span v-if="item.ad" class="ad">Ad</span>{{ item.title }}</b>
          <div>{{ item.by }}</div>
        </div>
      </div>
    </div>
    <div v-click class="pointer">
      <svg viewBox="0 0 90 60" aria-hidden="true">
        <path d="M86 30 H8 M22 14 L6 30 L22 46" />
      </svg>
      <span>???</span>
    </div>
  </div>
</template>

<style scoped>
.wrap { display: grid; grid-template-columns: 570px 1fr; gap: 16px; align-items: center; }
.playlist { display: grid; gap: 10px; }
.item { display: grid; grid-template-columns: 16px 110px 1fr; gap: 14px; align-items: center; padding: 10px 14px; border-radius: 10px; background: var(--card); font-size: 16px; line-height: 1.3; }
.item b { font-size: 18px; font-weight: 650; }
.index { color: var(--muted); }
.image { display: block; aspect-ratio: 16 / 9; overflow: hidden; border-radius: 6px; background: #f6f4f0; }
.image img { display: block; width: 100%; height: 100%; object-fit: cover; }
.image.logo { padding: 6px; }
.image.logo img { object-fit: contain; }
.ad { margin-right: 8px; padding: 1px 6px; border-radius: 4px; background: #1d4ed8; color: #fff; font-size: 13px; }
.pointer { display: flex; align-items: center; gap: 12px; color: var(--accent); font-size: 80px; font-weight: 800; line-height: 1; }
.pointer svg { flex: none; width: 80px; fill: none; stroke: currentColor; stroke-width: 6; stroke-linecap: round; stroke-linejoin: round; }
</style>
