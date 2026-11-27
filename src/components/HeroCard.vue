<script setup lang="ts">
const strings = Array.from({ length: 15 }, (_, i) => ({ y: 42 + i * 12, end: 25 + i * 15.9 }))
const positions = [[36, 10], [65, 10], [94, 9], [123, 8], [152, 8], [181, 9], [210, 10], [239, 11], [268, 12], [297, 12], [326, 11], [355, 10]]
const points = positions.map(([x, string]) => {
  const { y, end } = strings[string]
  return { x: x + 20, y: y + (end - y) * x / 398 }
})
</script>
<template>
  <div class="hero-art" aria-hidden="true">
    <svg viewBox="0 0 510 340" fill="none">
      <defs>
        <linearGradient id="hero-paper" x2="1" y2="1" gradientUnits="objectBoundingBox">
          <stop stop-color="#fffaf2"/>
          <stop offset="1" stop-color="#eee3f8"/>
        </linearGradient>
        <pattern id="hero-dots" width="15" height="15" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1" fill="#a18daf" opacity=".55"/>
        </pattern>
      </defs>
      <path d="M46 180C46 86 123 24 271 24s211 52 211 145-91 145-211 145S46 274 46 180Z" stroke="#c4a9dc" stroke-opacity=".22"/>
      <path d="M71 175C71 102 155 48 269 48s201 53 201 127-90 116-201 116S71 247 71 175Z" stroke="#c4a9dc" stroke-opacity=".17"/>
      <path d="M23 50h110v115H23zM380 189h110v120H380z" fill="url(#hero-dots)"/>
      <g transform="translate(64 50) rotate(8 210 135)">
        <rect width="420" height="270" rx="13" fill="#191222" opacity=".28" transform="translate(2 12)"/>
        <rect width="420" height="270" rx="13" fill="#b99bd3"/>
        <path d="M20 29 389 10q12-1 12 11v227q0 11-12 10L20 237Z" fill="url(#hero-paper)" stroke="#d6c1e5"/>
        <path d="M20 29 389 10q12-1 12 11v227q0 11-12 10L20 237Z" fill="none" stroke="#81678e" stroke-opacity=".55" stroke-dasharray="4 5"/>
        <text x="51" y="72" fill="#4a355b" font-family="Fraunces Variable, Georgia, serif" font-size="23">Ode to Joy</text>
        <text x="52" y="90" fill="#695477" font-family="Manrope Variable, sans-serif" font-size="9.4" letter-spacing="1.05">LUDWIG VAN BEETHOVEN</text>
        <line v-for="(string, i) in strings" :key="i" x1="20" :y1="string.y" x2="418" :y2="string.end" stroke="#775e89" stroke-opacity=".44" stroke-width=".75"/>
        <polyline :points="points.map(p => p.x + ',' + p.y).join(' ')" stroke="#583d73" stroke-width="2.2" stroke-linejoin="round"/>
        <circle v-for="p in points" :key="p.x" :cx="p.x" :cy="p.y" r="4.75" fill="#583d73" stroke="#faf4fc" stroke-width=".85"/>
      </g>
      <path d="M63 80c0 9-5 14-14 14 9 0 14 5 14 14 0-9 5-14 14-14-9 0-14-5-14-14ZM455 35c0 8-4 12-12 12 8 0 12 4 12 12 0-8 4-12 12-12-8 0-12-4-12-12Z" fill="#e4bfa2"/>
      <circle cx="42" cy="204" r="3" fill="#d1abd9"/>
      <circle cx="483" cy="92" r="3" fill="#ccb0e6"/>
    </svg>
  </div>
</template>
