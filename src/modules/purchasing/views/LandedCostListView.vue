<script setup lang="ts">
import { FilePlus2 } from 'lucide-vue-next'
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { errorMessage } from '@/app/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import ListPager from '@/components/ui/ListPager.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { useBooks } from '@/modules/accounting/shared'
import { purchasingApi, type LandedCost, type Paged } from '../api'
import PurchasingTabs from '../components/PurchasingTabs.vue'

/** Freight, customs and clearing added to the cost of received goods. */
const { t } = useI18n()
const format = useFormat()
const toast = useToast()
const session = useSession()
const router = useRouter()
const { local, amount } = useBooks()

const page = ref<Paged<LandedCost> | null>(null)
const loading = ref(false)
const perPage = ref(50)

async function load(pageNo = 1): Promise<void> {
  loading.value = true
  try {
    page.value = await purchasingApi.landedCosts({ page: pageNo, per_page: perPage.value })
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    loading.value = false
  }
}
onMounted(() => load())
</script>

<template>
  <div>
    <PageHeader :title="t('nav.purchasing')" :subtitle="t('purchasing.landed.intro')">
      <template v-if="session.can('purchasing.pay')" #actions>
        <AppButton variant="primary" :icon="FilePlus2" :to="{ name: 'purchasing.landed.create' }">{{
          t('purchasing.landed.new')
        }}</AppButton>
      </template>
    </PageHeader>
    <PurchasingTabs />

    <AppCard :padded="false">
      <div class="flex items-center justify-end border-b border-line px-4 py-2">
        <ListPager v-if="page && page.total" :meta="page" @change="(p, n) => ((perPage = n), load(p))" />
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="border-b border-line text-xs text-ink-soft">
            <tr>
              <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.code') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.date') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.landed.receipt') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.landed.description') }}</th>
              <th class="px-4 py-3 text-start font-medium">{{ t('purchasing.landed.charged_by') }}</th>
              <th class="px-4 py-3 text-end font-medium">{{ t('purchasing.landed.before_vat') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr
              v-for="c in page?.data ?? []"
              :key="c.id"
              class="cursor-pointer hover:bg-surface-muted/60"
              @click="router.push({ name: 'purchasing.landed.show', params: { id: c.id } })"
            >
              <td class="px-4 py-2.5 font-mono text-xs whitespace-nowrap">{{ c.code }}</td>
              <td class="px-4 py-2.5 whitespace-nowrap">{{ format.date(c.date) }}</td>
              <td class="px-4 py-2.5 font-mono text-xs">{{ c.receipt.code }}</td>
              <td class="px-4 py-2.5">{{ c.description }}</td>
              <td class="px-4 py-2.5">{{ local(c.supplier.name_en, c.supplier.name_ar) }}</td>
              <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(c.amount) }}</td>
            </tr>
            <tr v-if="!loading && page && !page.data.length">
              <td colspan="6" class="px-4 py-10 text-center text-ink-soft">{{ t('purchasing.landed.empty') }}</td>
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
