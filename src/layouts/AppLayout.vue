<script setup lang="ts">
import { useMediaQuery, useStorage } from '@vueuse/core'
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import SideNav from '@/layouts/SideNav.vue'
import TopBar from '@/layouts/TopBar.vue'
import ChatterDrawer from '@/modules/chatter/ChatterDrawer.vue'
import RecordChatter from '@/modules/chatter/RecordChatter.vue'

const route = useRoute()
const isDesktop = useMediaQuery('(min-width: 1024px)')
const isLarge = useMediaQuery('(min-width: 1280px)')
const isXl = useMediaQuery('(min-width: 1536px)')
const chatterPlacement = useStorage<'side' | 'bottom'>('chatter-placement', 'side')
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

/** Record pages show their chatter (history, notes, activities): beside the page on wide screens, else below. */
const chatter = computed(() => {
  const id = route.params.id
  return route.meta.chatter && typeof id === 'string' && id !== 'new' ? { type: route.meta.chatter, id } : null
})

/** Room for the chatter beside the page: a very wide screen, or a large one with the menu folded away. */
const isWide = computed(() => isXl.value || (isLarge.value && collapsed.value))
const chatterBeside = computed(() => chatter.value !== null && isWide.value && chatterPlacement.value === 'side')

// A link to a record's chatter (#chatter), from the bell or the activities page, scrolls to it.
watch(
  () => [route.fullPath, chatter.value] as const,
  () => {
    if (route.hash === '#chatter') setTimeout(() => document.getElementById('chatter')?.scrollIntoView({ behavior: 'smooth' }), 600)
  },
  { immediate: true },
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
        <div :class="chatterBeside ? 'flex items-start gap-6' : ''">
          <div class="min-w-0 flex-1">
            <RouterView />
            <div v-if="chatter && !chatterBeside" id="chatter" class="mt-8 scroll-mt-20 print:hidden">
              <RecordChatter
                :id="chatter.id"
                :key="chatter.type + chatter.id"
                :type="chatter.type"
                :can-dock="isWide"
                @placement="chatterPlacement = $event"
              />
            </div>
          </div>
          <aside v-if="chatter && chatterBeside" id="chatter" class="sticky top-22 h-[calc(100dvh-7rem)] w-[400px] shrink-0 print:hidden">
            <RecordChatter
              :id="chatter.id"
              :key="chatter.type + chatter.id"
              :type="chatter.type"
              side
              can-dock
              @placement="chatterPlacement = $event"
            />
          </aside>
        </div>
      </main>
    </div>
    <ChatterDrawer />
  </div>
</template>
