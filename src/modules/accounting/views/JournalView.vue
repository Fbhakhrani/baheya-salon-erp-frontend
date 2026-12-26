<script setup lang="ts">
import { ExternalLink, Undo2 } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageLoader from '@/components/ui/PageLoader.vue'
import { errorMessage } from '@/app/http'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import AccountingTabs from '../components/AccountingTabs.vue'
import { accountingApi, type JournalDetail } from '../api'
import { monthStart, sourceRoute, today, useBooks } from '../shared'

/** One journal entry with its lines; entries made by hand can be reversed. */
const props = defineProps<{ id: string }>()
const { t } = useI18n()
const format = useFormat()
const toast = useToast()
const session = useSession()
const router = useRouter()
const { local, amount } = useBooks()

const entry = ref<JournalDetail | null>(null)
/** Why the entry could not be shown (it does not exist, or loading failed): shown instead of the loader. */
const failed = ref('')

async function load(): Promise<void> {
  entry.value = null
  failed.value = ''
  try {
    entry.value = await accountingApi.journal(props.id)
  } catch (error) {
    failed.value = errorMessage(error, t('common.something_wrong'))
  }
}
watch(() => props.id, load, { immediate: true })

/** A branch per line when the entry is company-wide or its lines are of different branches; cost centers when any line has one. */
const showBranch = computed(() => {
  const lines = entry.value?.lines ?? []
  return lines.some((l) => l.branch_id) && (!entry.value?.branch || lines.some((l) => l.branch_id !== lines[0]?.branch_id))
})
const showCenter = computed(() => (entry.value?.lines ?? []).some((l) => l.cost_center_id))

const totals = computed(() => ({
  debit: (entry.value?.lines ?? []).reduce((s, l) => s + Number(l.debit), 0),
  credit: (entry.value?.lines ?? []).reduce((s, l) => s + Number(l.credit), 0),
}))
const source = computed(() => (entry.value ? sourceRoute(entry.value.source_type, entry.value.source_id) : null))
const canReverse = computed(
  () => session.can('accounting.manage') && entry.value && ['manual', 'opening'].includes(entry.value.kind) && !entry.value.reversed_by_id,
)

const reverseOpen = ref(false)
const reverseForm = ref({ date: today(), memo: '' })
const reversing = ref(false)
/** A reversal is dated on or after its entry: by default, the entry's own date. */
function openReverse(): void {
  reverseForm.value = { date: entry.value?.date ?? today(), memo: '' }
  reverseOpen.value = true
}
async function reverse(): Promise<void> {
  if (!entry.value) return
  reversing.value = true
  try {
    const done = await accountingApi.reverseJournal(entry.value.id, { date: reverseForm.value.date, memo: reverseForm.value.memo || null })
    toast.success(t('accounting.journals.reversed_toast', { code: done.code }))
    reverseOpen.value = false
    await router.push({ name: 'accounting.journal', params: { id: done.id } })
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    reversing.value = false
  }
}
const ledgerLink = (accountId: string) => ({
  name: 'accounting.reports',
  query: { report: 'ledger', account_id: accountId, from: entry.value?.date ?? monthStart(), to: entry.value?.date ?? today() },
})
</script>

<template>
  <div>
    <PageHeader :title="t('nav.accounting')">
      <template #actions>
        <AppButton v-if="source" :icon="ExternalLink" :to="source">{{ t('accounting.journals.open_source') }}</AppButton>
        <AppButton v-if="canReverse" variant="danger" :icon="Undo2" @click="openReverse">{{ t('accounting.journals.reverse') }}</AppButton>
      </template>
    </PageHeader>
    <AccountingTabs />

    <div v-if="failed" class="rounded-xl border border-line bg-surface p-8 text-center">
      <p class="text-ink">{{ failed }}</p>
      <AppButton class="mt-4" variant="secondary" @click="router.push({ name: 'accounting.journals' })">{{
        t('accounting.journals.back_to_list')
      }}</AppButton>
    </div>
    <PageLoader v-else-if="!entry" />
    <template v-else>
      <AppCard class="mb-4">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p class="font-mono text-lg font-semibold">{{ entry.code }}</p>
            <p class="text-sm text-ink-soft">{{ entry.memo || '—' }}</p>
          </div>
          <span class="rounded-full bg-surface-muted px-3 py-1 text-xs font-medium">
            {{ entry.source_type ? t(`accounting.sources.${entry.source_type}`) : t(`accounting.kinds.${entry.kind}`) }}
          </span>
        </div>
        <dl class="mt-4 grid gap-4 text-sm sm:grid-cols-4">
          <div>
            <dt class="text-xs text-ink-soft">{{ t('accounting.date') }}</dt>
            <dd>{{ format.date(entry.date) }}</dd>
          </div>
          <div>
            <dt class="text-xs text-ink-soft">{{ t('accounting.journals.reference') }}</dt>
            <dd class="font-mono text-xs">{{ entry.reference || '—' }}</dd>
          </div>
          <div>
            <dt class="text-xs text-ink-soft">{{ t('accounting.branch') }}</dt>
            <dd>{{ entry.branch ? local(entry.branch.name_en, entry.branch.name_ar) : '—' }}</dd>
          </div>
          <div>
            <dt class="text-xs text-ink-soft">{{ t('accounting.journals.entered_by') }}</dt>
            <dd>{{ entry.creator?.name ?? t('accounting.journals.automatic') }}</dd>
          </div>
        </dl>
        <p v-if="entry.reverses" class="mt-4 text-sm text-warning">
          {{ t('accounting.journals.reverses', { code: entry.reverses }) }}
          <RouterLink :to="{ name: 'accounting.journal', params: { id: entry.reverses_id! } }" class="underline">{{
            t('accounting.view')
          }}</RouterLink>
        </p>
        <p v-if="entry.reversed_by" class="mt-4 text-sm text-warning">
          {{ t('accounting.journals.reversed_by', { code: entry.reversed_by }) }}
          <RouterLink :to="{ name: 'accounting.journal', params: { id: entry.reversed_by_id! } }" class="underline">{{
            t('accounting.view')
          }}</RouterLink>
        </p>
      </AppCard>

      <AppCard :padded="false">
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="border-b border-line text-xs text-ink-soft">
              <tr>
                <th class="px-4 py-3 text-start font-medium">{{ t('accounting.account') }}</th>
                <th class="px-4 py-3 text-start font-medium">{{ t('accounting.journals.memo') }}</th>
                <th class="px-4 py-3 text-start font-medium">{{ t('accounting.journals.party') }}</th>
                <th v-if="showBranch" class="px-4 py-3 text-start font-medium">{{ t('accounting.branch') }}</th>
                <th v-if="showCenter" class="px-4 py-3 text-start font-medium">{{ t('accounting.cost_center') }}</th>
                <th class="px-4 py-3 text-end font-medium">{{ t('accounting.debit') }}</th>
                <th class="px-4 py-3 text-end font-medium">{{ t('accounting.credit') }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-line">
              <tr v-for="l in entry.lines" :key="l.id">
                <td class="px-4 py-2.5">
                  <RouterLink :to="ledgerLink(l.account_id)" class="hover:underline">
                    <span class="font-mono text-xs text-ink-soft">{{ l.account.code }}</span>
                    {{ local(l.account.name_en, l.account.name_ar) }}
                  </RouterLink>
                </td>
                <td class="px-4 py-2.5 text-ink-soft">{{ l.memo || '' }}</td>
                <td class="px-4 py-2.5">{{ l.party_name ? local(l.party_name.en, l.party_name.ar) : '' }}</td>
                <td v-if="showBranch" class="px-4 py-2.5">{{ l.branch ? local(l.branch.name_en, l.branch.name_ar) : '' }}</td>
                <td v-if="showCenter" class="px-4 py-2.5">
                  {{ l.cost_center ? local(l.cost_center.name_en, l.cost_center.name_ar) : '' }}
                </td>
                <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(l.debit, true) }}</td>
                <td class="px-4 py-2.5 text-end tabular-nums">{{ amount(l.credit, true) }}</td>
              </tr>
            </tbody>
            <tfoot class="border-t-2 border-line font-semibold">
              <tr>
                <td :colspan="3 + (showBranch ? 1 : 0) + (showCenter ? 1 : 0)" class="px-4 py-3">{{ t('accounting.total') }}</td>
                <td class="px-4 py-3 text-end tabular-nums">{{ amount(totals.debit) }}</td>
                <td class="px-4 py-3 text-end tabular-nums">{{ amount(totals.credit) }}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </AppCard>
      <p v-if="entry.kind === 'auto'" class="mt-3 text-xs text-muted">{{ t('accounting.journals.auto_hint') }}</p>
    </template>

    <AppDialog v-model:open="reverseOpen" :title="t('accounting.journals.reverse')">
      <p class="mb-4 text-sm text-ink-soft">{{ t('accounting.journals.reverse_hint') }}</p>
      <div class="grid gap-4">
        <AppInput v-model="reverseForm.date" type="date" :min="entry?.date" :label="t('accounting.date')" />
        <AppInput v-model="reverseForm.memo" :label="t('accounting.journals.memo')" />
      </div>
      <template #footer>
        <AppButton @click="reverseOpen = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="danger" :loading="reversing" @click="reverse">{{ t('accounting.journals.reverse') }}</AppButton>
      </template>
    </AppDialog>
  </div>
</template>
