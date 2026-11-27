<script setup lang="ts">
defineProps<{ name: string; size?: number }>()
const paths: Record<string, string> = {
  harp: 'M5 20h14M7 20V5a2 2 0 0 1 3-1.7L20 9l-5 11M10 5v12m3-10v10m3-8v8',
  music: 'M9 18V5l11-2v13M9 10l11-2M9 18a3 2 0 1 1-3-2c1.65 0 3 .9 3 2Zm11-2a3 2 0 1 1-3-2c1.65 0 3 .9 3 2Z',
  search: 'M21 21l-4.4-4.4M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z',
  upload: 'M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5',
  download: 'M12 3v13m-5-5 5 5 5-5M4 16v5h16v-5',
  print: 'M6 8V3h12v5M6 17H3V9h18v8h-3M6 14h12v7H6zm12-2h.01',
  sliders: 'M4 7h5m4 0h7M4 17h10m4 0h2M9 4v6m5 4v6',
  file: 'M13 3H5v18h14V9Zm0 0v6h6M8 13h8m-8 4h6',
  link: 'M10 13a4 4 0 0 0 6 .5l4-4a4 4 0 0 0-5.6-5.6L12 6m2 5a4 4 0 0 0-6-.5l-4 4a4 4 0 0 0 5.6 5.6L12 18',
  check: 'm5 12 4 4L19 6',
  close: 'm6 6 12 12M18 6 6 18',
  play: 'm8 5 12 7-12 7Z',
  stop: 'M6 6h12v12H6z',
  help: 'M12 17h.01M9 9a3 3 0 1 1 5 2.2c-1 .8-2 1.3-2 2.8M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
  eye: 'M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  paper: 'M5 3h14v18H5zM8 8h8m-8 4h8m-8 4h5',
  library: 'M3 4h4v16H3zm7 0h4v16h-4zm7 1 3-1 4 15-3 1z',
  spark: 'M12 2c0 6 4 10 10 10-6 0-10 4-10 10 0-6-4-10-10-10 6 0 10-4 10-10z',
}
</script>

<template>
  <svg :width="size ?? 20" :height="size ?? 20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path :d="paths[name]" />
  </svg>
</template>
