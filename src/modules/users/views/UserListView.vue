<script setup lang="ts">
import SortButton from '@/components/ui/SortButton.vue'
import { watchDebounced } from '@vueuse/core'
import { Plus, Search } from 'lucide-vue-next'
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import ListPager from '@/components/ui/ListPager.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useSession } from '@/modules/auth/session'
import UsersTabs from '@/modules/users/components/UsersTabs.vue'
import { usersApi, type AppUser } from '@/modules/users/api'
import type { Paginated } from '@/types/api'

/** Who can sign in, with their roles at each branch. */
const { t, locale } = useI18n()
const router = useRouter()
const session = useSession()
const format = useFormat()

const page = ref<Paginated<AppUser> | null>(null)
const search = ref('')
const loading = ref(false)
const perPage = ref(30)
/** The order chosen by a column heading: by name until one is. */
const sort = ref('')

async function load(p = 1): Promise<void> {
  loading.value = true
  try {
    page.value = await usersApi.list({
      search: search.value.trim() || undefined,
      sort: sort.value || undefined,
      page: p,
      per_page: perPage.value,
    })
  } finally {
    loading.value = false
  }
}
onMounted(() => void load())
watchDebounced(search, () => void load(), { debounce: 300 })
watch(sort, () => void load())

const roleText = (r: AppUser['roles'][number]) => {
  const role = (locale.value === 'ar' && r.role_name_ar) || r.role_name_en || ''
  const branch = r.branch_id ? (locale.value === 'ar' && r.branch_name_ar) || r.branch_name_en : t('users.all_branches')
  return `${role} · ${branch}`
}
const canManage = computed(() => session.can('users.manage'))
function setPage(p: number, size: number): void {
  perPage.value = size
  void load(p)
}
</script>

<template>
  <div>
    <PageHeader :title="t('nav.users')" :subtitle="t('users.subtitle')">
      <template #actions>
        <AppButton v-if="canManage" variant="primary" :icon="Plus" :to="{ name: 'users.create' }">{{ t('users.new_user') }}</AppButton>
      </template>
    </PageHeader>
    <UsersTabs />
    <AppCard :padded="false">
      <div class="flex flex-wrap items-center gap-3 border-b border-line p-4">
        <div class="relative min-w-56 flex-1">
          <Search class="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <input
            v-model="search"
            type="search"
            class="h-10 w-full rounded-lg border border-line bg-surface ps-9 pe-3 text-sm"
            :placeholder="t('users.search')"
            :aria-label="t('users.search')"
          />
        </div>
        <ListPager v-if="page" :meta="page.meta" @change="setPage" />
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-sm" :class="loading ? 'opacity-70' : ''">
          <thead class="border-b border-line bg-surface-muted/60 text-xs text-muted">
            <tr>
              <th class="px-4 py-2.5 text-start font-medium"><SortButton v-model:sort="sort" by="name" :label="t('users.name')" /></th>
              <th class="px-4 py-2.5 text-start font-medium">{{ t('users.roles_col') }}</th>
              <th class="hidden px-4 py-2.5 text-start font-medium md:table-cell">
                <SortButton v-model:sort="sort" by="last_login" :label="t('users.last_login')" />
              </th>
              <th class="px-4 py-2.5 text-start font-medium"><SortButton v-model:sort="sort" by="status" :label="t('common.status')" /></th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr
              v-for="u in page?.data ?? []"
              :key="u.id"
              class="cursor-pointer hover:bg-surface-muted/40"
              @click="router.push({ name: 'users.edit', params: { id: u.id } })"
            >
              <td class="px-4 py-3">
                <p class="font-medium text-ink">{{ u.name }}</p>
                <p class="text-xs text-muted" dir="ltr">
                  {{ u.email }}<template v-if="u.phone"> · {{ format.phone(u.phone) }}</template>
                </p>
              </td>
              <td class="px-4 py-3">
                <AppBadge v-if="u.is_owner" tone="brand" class="me-1">{{ t('users.owner') }}</AppBadge>
                <span v-for="(r, i) in u.roles" :key="i" class="me-1 mb-1 inline-block rounded bg-surface-muted px-2 py-0.5 text-xs">{{
                  roleText(r)
                }}</span>
                <span v-if="!u.is_owner && !u.roles.length" class="text-xs text-muted">{{ t('users.no_roles') }}</span>
              </td>
              <td class="hidden px-4 py-3 text-xs text-muted md:table-cell">
                {{ u.last_login_at ? format.relative(u.last_login_at) : t('users.never') }}
              </td>
              <td class="px-4 py-3">
                <AppBadge :tone="u.is_active ? 'success' : 'neutral'">{{ u.is_active ? t('users.active') : t('users.inactive') }}</AppBadge>
              </td>
            </tr>
            <tr v-if="page && !page.data.length">
              <td colspan="4" class="px-4 py-12 text-center text-sm text-muted">{{ t('common.no_results') }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </AppCard>
  </div>
</template>
