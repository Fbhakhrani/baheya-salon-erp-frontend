<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { navigation } from '@/layouts/navigation'
import { useSession } from '@/modules/auth/session'

const { t } = useI18n()
const session = useSession()

const route = useRoute()

const items = computed(() => navigation.filter((item) => !item.permission || session.canAny(item.permission)))
/** A page belongs to the menu item of its section, whichever of the section's tabs is open. */
const current = (label: string) => route.meta.section === label
</script>

<template>
  <nav class="scroll-thin px-3 py-4" :aria-label="t('nav.main')">
    <ul class="space-y-0.5">
      <li v-for="item in items" :key="item.key">
        <RouterLink
          :to="item.to"
          class="flex h-10 min-w-0 items-center gap-3 rounded-lg px-3 text-sm text-ink-soft hover:bg-surface-muted hover:text-ink"
          :class="current(item.label) ? 'bg-surface !text-ink font-medium shadow-(--shadow-card)' : ''"
          :aria-current="current(item.label) ? 'page' : undefined"
          active-class="bg-surface !text-ink font-medium shadow-(--shadow-card)"
          :exact-active-class="item.key === 'dashboard' ? 'bg-surface !text-ink font-medium shadow-(--shadow-card)' : ''"
        >
          <component :is="item.icon" class="size-4.5 shrink-0" />
          <span class="truncate">{{ t(item.label) }}</span>
        </RouterLink>
      </li>
    </ul>
  </nav>
</template>
