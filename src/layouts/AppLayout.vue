<script setup lang="ts">
import { useMediaQuery, useStorage } from '@vueuse/core'
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import SideNav from '@/layouts/SideNav.vue'
import TopBar from '@/layouts/TopBar.vue'

const route = useRoute()
const isDesktop = useMediaQuery('(min-width: 1024px)')
const collapsed = useStorage('nav-collapsed', false)
const mobileOpen = ref(false)

const navVisible = computed(() => (isDesktop.value ? !collapsed.value : mobileOpen.value))

function toggleNav(): void {
  if (isDesktop.value) collapsed.value = !collapsed.value
  else mobileOpen.value = !mobileOpen.value
}

watch(
  () => route.fullPath,
  () => (mobileOpen.value = false),
)
</script>

<template>
  <div class="min-h-dvh">
    <TopBar @toggle-nav="toggleNav" />
    <div class="flex">
      <div v-if="mobileOpen && !isDesktop" class="fixed inset-0 z-30 bg-ink/30" @click="mobileOpen = false" />
      <SideNav
        v-show="navVisible"
        class="z-40 w-64 shrink-0"
        :class="isDesktop ? 'sticky top-16 h-[calc(100dvh-4rem)]' : 'fixed inset-y-0 start-0 bg-surface shadow-xl'"
      />
      <main class="min-w-0 flex-1 px-4 py-6 sm:px-8">
        <RouterView />
      </main>
    </div>
  </div>
</template>
