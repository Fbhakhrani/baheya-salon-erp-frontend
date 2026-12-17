<script setup lang="ts">
import { onClickOutside } from '@vueuse/core'
import { ChevronRight, LogOut, Menu, RotateCw, Search } from 'lucide-vue-next'
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import BrandMark from '@/layouts/BrandMark.vue'
import LanguageSwitch from '@/layouts/LanguageSwitch.vue'
import { navigation } from '@/layouts/navigation'
import { useSession } from '@/modules/auth/session'
import NotificationBell from '@/modules/chatter/NotificationBell.vue'

defineEmits<{ toggleNav: [] }>()

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const session = useSession()

// "Clients › Clients" reads badly: only show the section when it differs from the page title.
const sectionLabel = computed(() => {
  const { section, title } = route.meta
  if (!section) return null
  return title && t(section) === t(title) ? null : t(section)
})

/** Where the section in the breadcrumb leads: the same page as its item in the side menu. */
const sectionLink = computed(() => navigation.find((item) => item.label === route.meta.section)?.to ?? null)

const menuOpen = ref(false)
const menu = useTemplateRef('menu')
onClickOutside(menu, () => (menuOpen.value = false))

const initials = computed(() =>
  (session.user?.name ?? '?')
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase(),
)

async function signOut(): Promise<void> {
  await session.logout()
  await router.push({ name: 'login' })
}
</script>

<template>
  <header class="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-surface/95 px-4 backdrop-blur sm:px-6">
    <button
      type="button"
      class="grid size-9 place-items-center rounded-lg hover:bg-surface-muted"
      :aria-label="t('nav.toggle')"
      @click="$emit('toggleNav')"
    >
      <Menu class="size-5" />
    </button>
    <RouterLink :to="{ name: 'dashboard' }" class="hidden sm:block">
      <BrandMark />
    </RouterLink>

    <nav class="hidden items-center gap-1.5 text-sm text-muted md:flex" :aria-label="t('nav.breadcrumb')">
      <template v-if="sectionLabel">
        <RouterLink v-if="sectionLink" :to="sectionLink" class="rounded hover:text-ink hover:underline">{{ sectionLabel }}</RouterLink>
        <span v-else>{{ sectionLabel }}</span>
        <ChevronRight class="size-3.5 rtl:rotate-180" />
      </template>
      <span class="text-ink">{{ route.meta.title ? t(route.meta.title) : '' }}</span>
    </nav>

    <div class="ms-auto flex items-center gap-2">
      <button
        type="button"
        class="hidden h-9 items-center gap-2 rounded-lg border border-line px-3 text-sm hover:bg-surface-muted sm:inline-flex"
        @click="router.go(0)"
      >
        <RotateCw class="size-4" />
        {{ t('common.reload') }}
      </button>
      <label class="relative hidden lg:block">
        <Search class="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
        <input
          type="search"
          :placeholder="t('common.search_everything')"
          class="h-9 w-64 rounded-lg border border-line bg-surface-muted ps-9 pe-14 text-sm focus:border-primary focus:outline-none"
        />
        <kbd class="absolute end-2 top-1/2 -translate-y-1/2 rounded bg-line px-1.5 py-0.5 text-[10px] text-muted">Ctrl K</kbd>
      </label>
      <LanguageSwitch />
      <NotificationBell />

      <div ref="menu" class="relative">
        <button
          type="button"
          class="flex items-center gap-2 rounded-lg px-2 py-1 hover:bg-surface-muted"
          :aria-expanded="menuOpen"
          @click="menuOpen = !menuOpen"
        >
          <span class="hidden text-end text-sm leading-tight sm:block">
            <span class="block text-ink">{{ session.user?.name }}</span>
            <span class="block text-xs text-muted">{{ session.companyName($i18n.locale) }}</span>
          </span>
          <span class="grid size-9 place-items-center rounded-full bg-success-soft text-sm font-semibold text-success">{{ initials }}</span>
        </button>
        <div v-if="menuOpen" class="absolute end-0 top-12 w-56 rounded-xl border border-line bg-surface p-1.5 shadow-lg">
          <p class="truncate px-3 py-2 text-xs text-muted">{{ session.user?.email }}</p>
          <button
            type="button"
            class="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-danger hover:bg-danger-soft"
            @click="signOut"
          >
            <LogOut class="size-4 rtl:rotate-180" />
            {{ t('auth.sign_out') }}
          </button>
        </div>
      </div>
    </div>
  </header>
</template>
