<script setup lang="ts">
import { ArrowUpRight, Star } from 'lucide-vue-next'
import { useRoute } from 'vue-router'
import { categories, tools } from '@/tools/registry'

defineProps<{ favorites: string[] }>()
const route = useRoute()
</script>

<template>
  <section v-if="route.name === 'missing'" class="home-intro">
    <h1>找不到這個工具</h1>
    <RouterLink to="/" class="button">回工具箱</RouterLink>
  </section>
  <section v-else class="home">
    <div class="home-intro">
      <h1>個人工具箱</h1>
      <p>整理程式碼、比對文本，或做一張 Slack 表情。</p>
    </div>
    <div class="tool-index">
      <section v-for="(label, category) in categories" :key="category" class="index-group">
        <h2>{{ label }}</h2>
        <RouterLink v-for="tool in tools.filter(item => item.category === category)" :key="tool.id" :to="'/tools/' + tool.id" class="tool-index-row">
          <span class="tool-icon"><component :is="tool.icon" :size="22" /></span>
          <span><strong>{{ tool.title }}</strong><small>{{ tool.description }}</small></span>
          <Star v-if="favorites.includes(tool.id)" :size="15" class="favorite-star" aria-label="已收藏"/>
          <ArrowUpRight :size="19" class="index-arrow" aria-hidden="true"/>
        </RouterLink>
      </section>
    </div>
  </section>
</template>
