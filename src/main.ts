import { createPinia } from 'pinia'
import { createApp } from 'vue'
import App from '@/App.vue'
import { i18n } from '@/app/i18n'
import { router } from '@/app/router'
import { vTabBar } from '@/app/tabBar'
import '@/styles/main.css'

createApp(App).use(createPinia()).use(router).use(i18n).directive('tab-bar', vTabBar).mount('#app')
