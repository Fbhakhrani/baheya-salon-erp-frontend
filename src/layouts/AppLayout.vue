<script setup lang="ts">
import TopProgress from '@/components/ui/TopProgress.vue'
import { useMediaQuery, useStorage } from '@vueuse/core'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { useToast } from '@/composables/useToast'
import SideNav from '@/layouts/SideNav.vue'
import TopBar from '@/layouts/TopBar.vue'
import ChatterDrawer from '@/modules/chatter/ChatterDrawer.vue'
import RecordChatter from '@/modules/chatter/RecordChatter.vue'
import FilePreview from '@/modules/chatter/FilePreview.vue'
import { chatterPanel, closePreview, filePreview } from '@/modules/chatter/api'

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
  () => {
    mobileOpen.value = false
    typed.value = false
  },
)

/*
 * Names and descriptions written by the server (journal memos, statuses, messages) come in the
 * language of the request, so the page is loaded again after a language switch, unless the user
 * has typed into it: then a note asks them to reload once their work is saved.
 */
const { t, locale } = useI18n()
const toast = useToast()
const typed = ref(false)
const pageKey = ref(0)
// The page is built again when the record in the address changes (one invoice to another from the
// search box), not only when another kind of page opens: pages load their record when they open.
watch(locale, () => {
  if (typed.value) toast.info(t('common.reload_for_language'))
  else pageKey.value++
})

/** Record pages show their chatter (history, notes, activities): beside the page on wide screens, else below. */
const chatter = computed(() => {
  const id = route.params.id
  return route.meta.chatter && typeof id === 'string' && id !== 'new' ? { type: route.meta.chatter, id } : null
})

/** Room for the chatter beside the page: a very wide screen, or a large one with the menu folded away. */
const isWide = computed(() => isXl.value || (isLarge.value && collapsed.value))
/** An attached file open on a record page takes the column beside it, like Odoo; the chatter moves below. */
const previewBeside = computed(() => filePreview.file !== null && chatter.value !== null && isWide.value && !chatterPanel.open)
const chatterBeside = computed(() => chatter.value !== null && isWide.value && chatterPlacement.value === 'side' && !previewBeside.value)

// Leaving the page closes the file.
watch(
  () => route.path,
  () => closePreview(),
)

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
    <TopProgress />
    <TopBar @toggle-nav="toggleNav" />
    <div class="flex">
      <div v-if="mobileOpen && !isDesktop" class="fixed inset-0 z-30 bg-ink/30" @click="mobileOpen = false" />
      <SideNav
        v-show="navVisible"
        class="z-40 w-64 shrink-0"
        :class="isDesktop ? 'sticky top-16 h-[calc(100dvh-4rem)]' : 'fixed inset-y-0 start-0 bg-surface shadow-xl'"
      />
      <main class="min-w-0 flex-1 px-4 py-6 sm:px-8" @input="typed = true" @change="typed = true">
        <div :class="chatterBeside || previewBeside ? 'flex items-start gap-6' : ''">
          <div class="min-w-0 flex-1">
            <RouterView :key="`${route.path}#${pageKey}`" />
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
          <aside v-if="previewBeside" class="sticky top-22 h-[calc(100dvh-7rem)] w-[clamp(460px,44%,820px)] shrink-0 print:hidden">
            <FilePreview />
          </aside>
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
    <!-- A file opened where there is no room beside the page: a pane over the right side. -->
    <Teleport to="body">
      <div v-if="filePreview.file && !previewBeside" class="fixed inset-0 z-[70] flex justify-end bg-ink/30" @mousedown.self="closePreview">
        <div class="h-full w-full max-w-3xl"><FilePreview overlay /></div>
      </div>
    </Teleport>
  </div>
</template>
