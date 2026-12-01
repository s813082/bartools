<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { DialogRoot, DialogPortal, DialogOverlay, DialogContent, DialogTitle, DialogDescription, DialogClose } from 'reka-ui'
import { ChevronRight, Menu, Moon, Search, SquareTerminal, Star, Sun, X } from 'lucide-vue-next'
import Button from '@/components/ui/Button.vue'
import { categories, tools } from '@/tools/registry'
import { useDraft } from '@/shared/useDraft'

const route = useRoute()
const router = useRouter()
const { value: theme } = useDraft('app', 'theme', matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
const { value: savedFavorites } = useDraft('app', 'favorites', '[]')
const favorites = computed<string[]>(() => {
  try {
    const ids: unknown = JSON.parse(savedFavorites.value)
    return Array.isArray(ids) ? ids.filter(id => tools.some(tool => tool.id === id)) : []
  } catch { return [] }
})
const activeTool = computed(() => tools.find(tool => tool.id === route.name))
const searchOpen = ref(false)
const drawer = ref<HTMLDialogElement>()
const search = ref<HTMLInputElement>()
const query = ref('')
const selected = ref(0)
const results = computed(() => {
  const terms = query.value.trim().toLocaleLowerCase().split(/\s+/)
  return tools.filter(tool => terms.every(term => [tool.title, tool.id, ...tool.keywords].join(' ').toLocaleLowerCase().includes(term)))
})
const shortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K'

watch(theme, value => {
  document.documentElement.classList.toggle('dark', value === 'dark')
  document.documentElement.dataset.mode = value
  document.documentElement.style.colorScheme = value
}, { immediate: true, flush: 'sync' })
watch(query, () => { selected.value = 0 })
watch(searchOpen, async open => {
  if (!open) return
  query.value = ''
  selected.value = 0
  await nextTick()
  search.value?.focus()
})
watch(() => route.fullPath, () => drawer.value?.close())

function toggleFavorite(id: string) {
  savedFavorites.value = JSON.stringify(favorites.value.includes(id) ? favorites.value.filter(item => item !== id) : [...favorites.value, id])
}
function go(id: string) {
  searchOpen.value = false
  drawer.value?.close()
  void router.push('/tools/' + id)
}
function searchKeys(event: KeyboardEvent) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    event.stopPropagation()
    drawer.value?.close()
    searchOpen.value = !searchOpen.value
  }
}
function selectResult(event: KeyboardEvent) {
  const count = results.value.length
  if (!count) return
  if (event.key === 'Enter') { event.preventDefault(); go(results.value[selected.value].id) }
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    selected.value = (selected.value + (event.key === 'ArrowDown' ? 1 : -1) + count) % count
  }
}
onMounted(() => window.addEventListener('keydown', searchKeys, true))
onUnmounted(() => window.removeEventListener('keydown', searchKeys, true))
</script>

<template>
  <div class="app-shell">
    <aside class="sidebar">
      <RouterLink class="brand" to="/"><span class="brand-icon"><SquareTerminal :size="21" /></span>bartools</RouterLink>
      <Button class="sidebar-search" @click="searchOpen = true"><Search :size="16" />搜尋工具<kbd>{{ shortcut }}</kbd></Button>
      <nav aria-label="工具導覽">
        <section v-if="favorites.length" class="nav-group">
          <h2>收藏</h2>
          <RouterLink v-for="tool in tools.filter(item => favorites.includes(item.id))" :key="tool.id" :to="'/tools/' + tool.id"><Star :size="16" />{{ tool.title }}</RouterLink>
        </section>
        <section v-for="(label, category) in categories" :key="category" class="nav-group">
          <h2>{{ label }}</h2>
          <RouterLink v-for="tool in tools.filter(item => item.category === category)" :key="tool.id" :to="'/tools/' + tool.id"><component :is="tool.icon" :size="16" />{{ tool.title }}</RouterLink>
        </section>
      </nav>
      <p class="sidebar-note">草稿儲存在這個瀏覽器</p>
    </aside>

    <div class="app-body">
      <header class="topbar">
        <Button size="icon" class="mobile-menu" aria-label="開啟工具選單" @click="drawer?.showModal()"><Menu :size="19" /></Button>
        <div class="breadcrumb"><RouterLink to="/">工具箱</RouterLink><template v-if="activeTool"><ChevronRight :size="14" /><span>{{ activeTool.title }}</span></template></div>
        <div class="top-actions">
          <Button size="icon" class="mobile-menu" aria-label="搜尋工具" @click="searchOpen = true"><Search :size="17" /></Button>
          <Button v-if="activeTool" size="icon" :aria-pressed="favorites.includes(activeTool.id)" :aria-label="favorites.includes(activeTool.id) ? '取消收藏' : '收藏工具'" @click="toggleFavorite(activeTool.id)"><Star :size="17" :class="{ 'favorite-star': favorites.includes(activeTool.id) }" /></Button>
          <Button size="icon" :aria-label="theme === 'dark' ? '切換淺色模式' : '切換深色模式'" @click="theme = theme === 'dark' ? 'light' : 'dark'"><Sun v-if="theme === 'dark'" :size="17" /><Moon v-else :size="17" /></Button>
        </div>
      </header>
      <main class="workspace">
        <header v-if="activeTool" class="tool-heading">
          <span class="tool-icon"><component :is="activeTool.icon" :size="24" /></span>
          <div><h1>{{ activeTool.title }}</h1><p>{{ activeTool.description }}</p></div>
        </header>
        <RouterView v-slot="{ Component }"><component :is="Component" :key="String(route.name)" :favorites="activeTool ? undefined : favorites" /></RouterView>
      </main>
    </div>
  </div>

  <dialog ref="drawer" class="mobile-drawer" aria-label="工具選單" @click.self="drawer?.close()">
    <div class="drawer-content">
      <div class="drawer-head"><RouterLink class="brand" to="/" @click="drawer?.close()"><span class="brand-icon"><SquareTerminal :size="21" /></span>bartools</RouterLink><Button size="icon" aria-label="關閉工具選單" @click="drawer?.close()"><X :size="18" /></Button></div>
      <Button class="sidebar-search" @click="drawer?.close(); searchOpen = true"><Search :size="16" />搜尋工具</Button>
      <nav aria-label="手機工具導覽">
        <section v-if="favorites.length" class="nav-group"><h2>收藏</h2><RouterLink v-for="tool in tools.filter(item => favorites.includes(item.id))" :key="tool.id" :to="'/tools/' + tool.id" @click="drawer?.close()"><Star :size="16" />{{ tool.title }}</RouterLink></section>
        <section v-for="(label, category) in categories" :key="category" class="nav-group">
          <h2>{{ label }}</h2>
          <RouterLink v-for="tool in tools.filter(item => item.category === category)" :key="tool.id" :to="'/tools/' + tool.id" @click="drawer?.close()"><component :is="tool.icon" :size="16" />{{ tool.title }}</RouterLink>
        </section>
      </nav>
    </div>
  </dialog>

  <DialogRoot v-model:open="searchOpen">
    <DialogPortal>
      <DialogOverlay class="palette-overlay" />
      <DialogContent class="palette" @open-auto-focus.prevent="search?.focus()">
        <div class="palette-head"><DialogTitle>搜尋工具</DialogTitle><DialogClose as-child><Button size="icon" aria-label="關閉搜尋"><X :size="17" /></Button></DialogClose></div>
        <label class="palette-input"><Search :size="18" /><input ref="search" v-model="query" placeholder="輸入名稱或關鍵字" aria-label="搜尋關鍵字" @keydown="selectResult" /></label>
        <div class="palette-results">
          <button v-for="(tool, index) in results" :key="tool.id" type="button" :class="{ 'palette-selected': index === selected }" @mouseenter="selected = index" @click="go(tool.id)"><component :is="tool.icon" :size="17" />{{ tool.title }}</button>
          <p v-if="!results.length">找不到符合的工具。</p>
        </div>
        <DialogDescription class="palette-help">↑ ↓ 選擇　Enter 開啟　Esc 關閉</DialogDescription>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
