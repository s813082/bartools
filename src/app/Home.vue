<script setup lang="ts">
import { Star } from 'lucide-vue-next'
import { useRoute } from 'vue-router'
import { categories, tools } from '@/tools/registry'

defineProps<{ favorites: string[] }>()
const route = useRoute()
const board = (Object.keys(categories) as (keyof typeof categories)[]).flatMap(category => tools.filter(tool => tool.category === category))
</script>

<template>
  <section v-if="route.name === 'missing'" class="missing">
    <h1>找不到這個工具</h1>
    <RouterLink to="/" class="button">回工具箱</RouterLink>
  </section>
  <section v-else class="home">
    <div class="home-intro">
      <h1>個人工具箱</h1>
      <p>整理程式碼、比對文本、換算單位與日期，或做一張 Slack 表情。</p>
    </div>
    <nav class="board" aria-label="全部工具">
      <div class="board-head" aria-hidden="true"><span>分類</span><span>工具</span><span>用途</span><span class="board-route">路徑</span></div>
      <RouterLink v-for="tool in board" :key="tool.id" :to="'/tools/' + tool.id" class="board-row" :style="{ '--line': 'var(--color-line-' + tool.category + ')' }">
        <span class="board-line">{{ categories[tool.category] }}</span>
        <span class="board-title">{{ tool.title }}<Star v-if="favorites.includes(tool.id)" :size="15" class="favorite-star" aria-label="已收藏" /></span>
        <span class="board-desc">{{ tool.description }}</span>
        <span class="board-route">/tools/{{ tool.id }}</span>
      </RouterLink>
    </nav>
  </section>
</template>
