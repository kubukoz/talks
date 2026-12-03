<!-- First block on top, the rest side by side below it.
     images: 'talks' (thumbnails) or 'ads' (library logos), taken from the API's resources. -->
<script setup>
const props = defineProps({ blocks: { type: Array, required: true } })

const load = files => Object.entries(files).sort(([a], [b]) => a.localeCompare(b)).map(([, url]) => url)
const thumbnails = load(import.meta.glob('../../api/src/main/resources/*/thumbnails/*.jpg', { eager: true, query: '?url', import: 'default' }))
const logos = load(import.meta.glob('../../api/src/main/resources/ads/logos/*', { eager: true, query: '?url', import: 'default' }))

// 24 thumbnails, spread evenly over all conferences.
const talks = Array.from({ length: Math.min(24, thumbnails.length) }, (_, i) => thumbnails[Math.floor(i * thumbnails.length / 24)])
const imagesOf = { talks, ads: logos }
</script>

<template>
  <div class="blocks">
    <div v-for="(b, i) in blocks" :key="b.title" class="block" :class="[{ first: i === 0 }, b.images]">
      <div class="title">{{ b.title }}</div>
      <div>{{ b.text }}</div>
      <div v-if="b.images" class="mosaic">
        <span v-for="src in imagesOf[b.images]" :key="src"><img :src="src" alt=""></span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.blocks { display: grid; grid-template-columns: 2fr 1fr; gap: 14px; max-width: 800px; margin-inline: auto; font-size: 18px; }
.block { padding: 12px 18px 16px; border-radius: 10px; background: var(--card); }
.block.first { grid-column: 1 / -1; background: var(--accent); color: #fff; }
.title { font-size: 24px; font-weight: 650; line-height: 1.25; }
.mosaic { display: grid; gap: 4px; margin-top: 10px; }
.talks .mosaic { grid-template-columns: repeat(6, 1fr); }
.ads .mosaic { grid-template-columns: repeat(3, 1fr); gap: 8px; }
.mosaic span { display: block; aspect-ratio: 16 / 9; overflow: hidden; border-radius: 4px; }
.ads .mosaic span { aspect-ratio: 4 / 3; padding: 6px; background: #f6f4f0; }
.mosaic img { display: block; width: 100%; height: 100%; object-fit: cover; }
.ads .mosaic img { object-fit: contain; }
</style>
