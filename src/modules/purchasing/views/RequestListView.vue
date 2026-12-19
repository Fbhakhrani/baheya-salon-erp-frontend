<script setup lang="ts">
import { FilePlus2 } from 'lucide-vue-next'
import { onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { errorMessage } from '@/app/http'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import ListPager from '@/components/ui/ListPager.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { useBooks } from '@/modules/accounting/shared'
import { purchasingApi, type Paged, type PaymentRequest } from '../api'
import PurchasingTabs from '../components/PurchasingTabs.vue'
import { requestTone } from '../shared'

/** Requests to pay suppliers: waiting for approval, approved and waiting to be paid, and done. */
const { t } = useI18n()
const format = useFormat()
const toast = useToast()
const session = useSession()
const route = useRoute()
const router = useRouter()
const { local, amount } = useBooks()

const filters = reactive({ status: String(route.query.status ?? '') })
const page = ref<Paged<PaymentRequest> | null>(null)
const loading = ref(false)
const perPage = ref(50)
const statuses = ['pending', 'approved', 'paid', 'rejected', 'cancelled']

async function load(pageNo = 1): Promise<void> {
  loading.value = true
  try {
    page.value = await purchasingApi.requests({ ...filters, page: pageNo, per_page: perPage.value })
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    loading.value = false
  }
}
watch(filters, () => {
  void router.replace({ query: Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) })
  void load()
})
onMounted(() => load())
</script>

<template>
  <div>
    <PageHeader :title="t('nav.purchasing')">
      <template v-if="session.can('purchasing.request')" #actions>
        <AppButton variant="primary" :icon="FilePlus2" :to="{ name: 'purchasing.request.create' }">{{
          t('purchasing.requests.new')
        }}</AppButton>
      </template>
    </PageHeader>
    <PurchasingTabs />

    <AppCard class="mb-4">
      <div class="inline-flex flex-wrap rounded-lg border border-line p-0.5 text-sm">
        <button
          v-for="s in ['', ...statuses]"
          :key="s"
          type="button"
          class="rounded-md px-3 py-1.5"
          :class="filters.status === s ? 'bg-primary text-white' : 'text-ink-soft hover:bg-surface-muted'"
          @click="filters.status = s"
        >
          {{ s ? t(`purchasing.requests.status.${s}`) : t('common.all') }}
        </button>
      </div>
    </AppCard>

    <AppCard :padded="false">
      <div class="flex items-center justify-end border-b border-line px-4 py-2">
        <ListPager v-if="page && page.total" :meta="page" @change="(p, n) => ((perPage = n), load(p))" />
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="border-b border-line text-xs text-ink-soft">
            <tr>
              <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.code') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.supplier') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.requests.requested_by') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.requests.needed_by') }}</th>
              <th class="px-4 py-3 text-end font-medium">{{ t('purchasing.amount') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('common.status') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr
              v-for="r in page?.data ?? []"
              :key="r.id"
              class="cursor-pointer hover:bg-surface-muted/60"
              @click="router.push({ name: 'purchasing.request', params: { id: r.id } })"
            >
              <td class="px-4 py-2.5 font-mono text-xs whitespace-nowrap">{{ r.code }}</td>
              <td class="px-4 py-2.5">{{ local(r.supplier.name_en, r.supplier.name_ar) }}</td>
              <td class="px-4 py-2.5">
                {{ r.requester?.name ?? '—' }}
                <span class="block text-xs text-muted">{{ format.date(r.created_at) }}</span>
              </td>
              <td class="px-4 py-2.5 whitespace-nowrap">{{ r.needed_by ? format.date(r.needed_by) : '—' }}</td>
              <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(r.amount) }}</td>
              <td class="px-4 py-2.5">
                <AppBadge :tone="requestTone[r.status]">{{ t(`purchasing.requests.status.${r.status}`) }}</AppBadge>
              </td>
            </tr>
            <tr v-if="!loading && page && !page.data.length">
              <td colspan="6" class="px-4 py-10 text-center text-ink-soft">{{ t('purchasing.requests.empty') }}</td>
            </tr>
            <tr v-if="loading && !page?.data.length">
              <td colspan="6" class="py-10 text-center"><AppSpinner /></td>
            </tr>
          </tbody>
        </table>
      </div>
    </AppCard>
  </div>
</template>
