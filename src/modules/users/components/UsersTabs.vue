<script setup lang="ts">
import ModuleTabs, { type ModuleTab } from '@/components/ui/ModuleTabs.vue'

/** Users and their roles. */
const tabs: ModuleTab[] = [
  { name: 'users', label: 'users.title', permission: 'users.view' },
  { name: 'roles', label: 'users.roles', permission: 'users.view' },
]
</script>

<template>
  <ModuleTabs :tabs="tabs" label="nav.users" />
</template>
