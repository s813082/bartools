import { createRouter, createWebHistory } from 'vue-router'
import Home from './Home.vue'
import { tools } from '@/tools/registry'

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'home', component: Home },
    ...tools.map(tool => ({ path: '/tools/' + tool.id, name: tool.id, component: tool.load, meta: { tool } })),
    { path: '/:pathMatch(.*)*', name: 'missing', component: Home },
  ],
  scrollBehavior: () => ({ top: 0 }),
})

router.afterEach(route => {
  const tool = tools.find(item => item.id === route.name)
  document.title = tool ? tool.title + ' | bartools' : 'bartools | 個人工具箱'
})
