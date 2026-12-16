<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useSession } from '@/modules/auth/session'

const { t } = useI18n()
const session = useSession()
const tabs = [
  { name: 'users', label: 'users.title', permission: 'users.view' },
  { name: 'roles', label: 'users.roles', permission: 'users.view' },
]
</script>

<template>
  <nav v-tab-bar class="mb-5 tab-bar gap-1 tab-bar-line" :aria-label="t('nav.users')">
    <RouterLink
      v-for="tab in tabs.filter((x) => session.can(x.permission))"
      :key="tab.name"
      :to="{ name: tab.name }"
      class="border-b-2 border-transparent px-4 py-2.5 text-sm whitespace-nowrap text-muted hover:text-ink"
      active-class="!border-primary font-medium !text-ink"
    >
      {{ t(tab.label) }}
    </RouterLink>
  </nav>
</template>
