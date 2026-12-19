<script setup lang="ts">
import { Plus } from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useSession } from '@/modules/auth/session'
import UsersTabs from '@/modules/users/components/UsersTabs.vue'
import { usersApi, type AppRole } from '@/modules/users/api'

/** Roles: named sets of permissions given to users, at a branch or everywhere. */
const { t, locale } = useI18n()
const router = useRouter()
const session = useSession()
const roles = ref<AppRole[] | null>(null)
const canManage = computed(() => session.can('roles.manage'))

onMounted(async () => {
  roles.value = await usersApi.roles()
})
const local = (r: AppRole) => (locale.value === 'ar' && r.name_ar) || r.name_en
</script>

<template>
  <div>
    <PageHeader :title="t('nav.users')" :subtitle="t('users.roles_subtitle')">
      <template #actions>
        <AppButton v-if="canManage" variant="primary" :icon="Plus" :to="{ name: 'roles.create' }">{{ t('users.new_role') }}</AppButton>
      </template>
    </PageHeader>
    <UsersTabs />
    <AppCard :padded="false">
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="border-b border-line bg-surface-muted/60 text-xs text-muted">
            <tr>
              <th class="px-4 py-2.5 text-start font-medium">{{ t('users.role') }}</th>
              <th class="px-4 py-2.5 text-end font-medium">{{ t('users.permissions_count') }}</th>
              <th class="px-4 py-2.5 text-end font-medium">{{ t('users.users_count') }}</th>
              <th class="px-4 py-2.5" />
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr
              v-for="r in roles ?? []"
              :key="r.id"
              class="hover:bg-surface-muted/40"
              :class="canManage ? 'cursor-pointer' : ''"
              @click="canManage && router.push({ name: 'roles.edit', params: { id: r.id } })"
            >
              <td class="px-4 py-3 font-medium text-ink">{{ local(r) }}</td>
              <td class="px-4 py-3 text-end tabular-nums">{{ r.permissions.length }}</td>
              <td class="px-4 py-3 text-end tabular-nums">{{ r.users_count ?? 0 }}</td>
              <td class="px-4 py-3 text-end">
                <AppBadge v-if="r.is_system" tone="neutral">{{ t('users.standard') }}</AppBadge>
                <AppBadge v-else tone="info">{{ t('users.custom') }}</AppBadge>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </AppCard>
  </div>
</template>
