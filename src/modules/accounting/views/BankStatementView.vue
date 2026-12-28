<script setup lang="ts">
import { ArrowLeft, Ban, CheckCircle2, Link2, Lock, Unlink, Wand2 } from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { errorMessage } from '@/app/http'
import { ask } from '@/composables/useAsk'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import AccountingTabs from '../components/AccountingTabs.vue'
import { accountingApi, type BankStatementDetail, type BankStatementLine, type BookLine } from '../api'
import { useBooks } from '../shared'

/** One bank statement: each line matched to the books, what is in transit, and the reconciliation. */
const props = defineProps<{ id: string }>()

const { t } = useI18n()
const toast = useToast()
const format = useFormat()
const session = useSession()
const { local, amount } = useBooks()

const detail = ref<BankStatementDetail | null>(null)
const loading = ref(false)
const busy = ref(false)
const isOpen = computed(() => detail.value?.statement.status === 'open')
const canManage = computed(() => session.can('accounting.manage') && isOpen.value)
const filter = ref<'all' | 'unmatched'>('all')
const lines = computed(() => (detail.value?.lines ?? []).filter((l) => filter.value === 'all' || l.status === 'unmatched'))

async function load(): Promise<void> {
  loading.value = !detail.value
  try {
    detail.value = await accountingApi.bankStatement(props.id)
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    loading.value = false
  }
}
onMounted(load)

/** Runs an action, then reloads; errors are shown as they come from the server. */
async function act(run: () => Promise<unknown>, done?: string): Promise<void> {
  busy.value = true
  try {
    await run()
    if (done) toast.success(done)
    await load()
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    busy.value = false
  }
}

const autoMatch = () =>
  act(async () => {
    const matched = await accountingApi.autoMatch(props.id)
    toast.success(t('accounting.bank.auto_matched', { count: matched }))
  })
const unmatch = (line: BankStatementLine) => act(() => accountingApi.unmatchLine(props.id, line.id))
const postAs = (line: BankStatementLine) =>
  act(
    () => accountingApi.postLine(props.id, line.id, Number(line.amount) < 0 ? 'fee' : 'interest'),
    Number(line.amount) < 0 ? t('accounting.bank.posted_fee') : t('accounting.bank.posted_interest'),
  )
const reconcile = () => act(() => accountingApi.reconcileStatement(props.id), t('accounting.bank.reconciled'))
async function reopen(): Promise<void> {
  if (await ask.confirm(t('accounting.bank.reopen_confirm'), { danger: false }))
    await act(() => accountingApi.reopenStatement(props.id), t('accounting.bank.reopened'))
}
async function cancel(): Promise<void> {
  if (await ask.confirm(t('accounting.bank.cancel_confirm')))
    await act(() => accountingApi.cancelStatement(props.id), t('accounting.bank.cancelled'))
}

// ---- Matching by hand ---------------------------------------------------------------------------
const matching = ref<BankStatementLine | null>(null)
const candidates = ref<BookLine[]>([])
const loadingCandidates = ref(false)
async function startMatch(line: BankStatementLine): Promise<void> {
  matching.value = line
  candidates.value = []
  loadingCandidates.value = true
  try {
    candidates.value = await accountingApi.statementCandidates(props.id, line.id)
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    loadingCandidates.value = false
  }
}
async function match(candidate: BookLine): Promise<void> {
  const line = matching.value
  if (!line) return
  matching.value = null
  await act(() => accountingApi.matchLine(props.id, line.id, candidate.id))
}

const statusTone = { unmatched: 'warning', matched: 'success', posted: 'info' } as const
const balanced = computed(
  () => detail.value && Number(detail.value.summary.difference) === 0 && Number(detail.value.summary.statement_difference) === 0,
)
</script>

<template>
  <div>
    <PageHeader :title="t('nav.accounting')">
      <template #actions>
        <RouterLink :to="{ name: 'accounting.bank_statements' }">
          <AppButton :icon="ArrowLeft">{{ t('accounting.bank.all_statements') }}</AppButton>
        </RouterLink>
      </template>
    </PageHeader>
    <AccountingTabs />

    <div v-if="loading" class="py-16 text-center"><AppSpinner /></div>
    <template v-else-if="detail">
      <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-lg font-semibold">
            {{ detail.statement.code }}
            <AppBadge
              :tone="detail.statement.status === 'reconciled' ? 'success' : detail.statement.status === 'cancelled' ? 'danger' : 'warning'"
              class="ms-2 align-middle"
            >
              {{ t(`accounting.bank.statuses.${detail.statement.status}`) }}
            </AppBadge>
          </h2>
          <p class="text-sm text-ink-soft">
            {{ detail.statement.account.code }} {{ local(detail.statement.account.name_en, detail.statement.account.name_ar) }} ·
            {{ format.date(detail.statement.period_from) }} – {{ format.date(detail.statement.period_to) }}
            <template v-if="detail.statement.reference">
              · <bdi>{{ detail.statement.reference }}</bdi></template
            >
          </p>
        </div>
        <div class="flex flex-wrap gap-2">
          <template v-if="canManage">
            <AppButton :icon="Wand2" :disabled="busy || !detail.summary.unmatched" @click="autoMatch">{{
              t('accounting.bank.auto_match')
            }}</AppButton>
            <AppButton variant="primary" :icon="CheckCircle2" :disabled="busy" @click="reconcile">{{
              t('accounting.bank.reconcile')
            }}</AppButton>
            <AppButton variant="danger" :icon="Ban" :disabled="busy" @click="cancel">{{ t('accounting.bank.cancel') }}</AppButton>
          </template>
          <AppButton
            v-if="detail.statement.status === 'reconciled' && session.can('accounting.close')"
            :icon="Lock"
            :disabled="busy"
            @click="reopen"
          >
            {{ t('accounting.bank.reopen') }}
          </AppButton>
        </div>
      </div>

      <div class="mb-4 grid gap-4 lg:grid-cols-2">
        <AppCard :title="t('accounting.bank.reconciliation')">
          <dl class="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-sm" data-test="reconciliation">
            <dt>{{ t('accounting.bank.closing') }}</dt>
            <dd class="text-end tabular-nums" dir="ltr">{{ amount(detail.statement.closing_balance) }}</dd>
            <dt class="text-ink-soft">{{ t('accounting.bank.plus_in_transit') }}</dt>
            <dd class="text-end tabular-nums text-ink-soft" dir="ltr">{{ amount(detail.summary.in_transit_total) }}</dd>
            <dt class="font-semibold">{{ t('accounting.bank.adjusted_bank') }}</dt>
            <dd class="text-end font-semibold tabular-nums" dir="ltr">{{ amount(detail.summary.adjusted_bank) }}</dd>
            <dt class="mt-2">{{ t('accounting.bank.book_balance') }}</dt>
            <dd class="mt-2 text-end tabular-nums" dir="ltr">{{ amount(detail.summary.book_balance) }}</dd>
            <dt class="text-ink-soft">{{ t('accounting.bank.plus_unmatched') }}</dt>
            <dd class="text-end tabular-nums text-ink-soft" dir="ltr">{{ amount(detail.summary.unmatched_total) }}</dd>
            <dt class="font-semibold">{{ t('accounting.bank.adjusted_book') }}</dt>
            <dd class="text-end font-semibold tabular-nums" dir="ltr">{{ amount(detail.summary.adjusted_book) }}</dd>
            <dt class="mt-2 font-bold">{{ t('accounting.bank.difference') }}</dt>
            <dd
              class="mt-2 text-end font-bold tabular-nums"
              :class="Number(detail.summary.difference) ? 'text-danger' : 'text-success'"
              dir="ltr"
            >
              {{ amount(detail.summary.difference) }}
            </dd>
          </dl>
          <p
            class="mt-3 rounded-lg p-2.5 text-sm"
            :class="balanced && !detail.summary.unmatched ? 'bg-success-soft text-success' : 'bg-warning-soft text-warning'"
          >
            <template v-if="Number(detail.summary.statement_difference)">
              {{ t('accounting.bank.statement_off', { amount: amount(detail.summary.statement_difference) }) }}
            </template>
            <template v-else-if="detail.summary.unmatched">{{
              t('accounting.bank.still_unmatched', { count: detail.summary.unmatched })
            }}</template>
            <template v-else-if="Number(detail.summary.difference)">{{ t('accounting.bank.difference_hint') }}</template>
            <template v-else>{{ t('accounting.bank.all_clear') }}</template>
          </p>
        </AppCard>

        <AppCard :title="t('accounting.bank.in_transit')" :padded="false">
          <p v-if="!detail.summary.in_transit.length" class="p-4 text-sm text-ink-soft">{{ t('accounting.bank.nothing_in_transit') }}</p>
          <table v-else class="w-full text-sm">
            <tbody class="divide-y divide-line">
              <tr v-for="b in detail.summary.in_transit" :key="b.id">
                <td class="px-4 py-2 whitespace-nowrap">{{ format.date(b.date) }}</td>
                <td class="px-4 py-2">
                  <span class="tabular-nums">{{ b.code }}</span>
                  <span v-if="b.memo" class="text-ink-soft">
                    · <bdi>{{ b.memo }}</bdi></span
                  >
                </td>
                <td class="px-4 py-2 text-end tabular-nums" dir="ltr">{{ amount(b.amount) }}</td>
              </tr>
            </tbody>
          </table>
          <p class="border-t border-line p-3 text-xs text-ink-soft">{{ t('accounting.bank.in_transit_hint') }}</p>
        </AppCard>
      </div>

      <AppCard :padded="false">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <h3 class="font-semibold">
            {{ t('accounting.bank.lines', { matched: detail.summary.matched, count: detail.summary.lines }) }}
          </h3>
          <select v-model="filter" class="h-9 rounded-lg border border-line bg-surface px-2 text-sm">
            <option value="all">{{ t('accounting.bank.show_all') }}</option>
            <option value="unmatched">{{ t('accounting.bank.show_unmatched') }}</option>
          </select>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="border-b border-line bg-surface-muted/60 text-xs font-semibold tracking-wide text-ink-soft uppercase">
              <tr>
                <th class="px-4 py-2.5 text-start">{{ t('accounting.date') }}</th>
                <th class="px-4 py-2.5 text-start">{{ t('accounting.bank.description') }}</th>
                <th class="px-4 py-2.5 text-end">{{ t('accounting.bank.money_out') }}</th>
                <th class="px-4 py-2.5 text-end">{{ t('accounting.bank.money_in') }}</th>
                <th class="px-4 py-2.5 text-start">{{ t('accounting.bank.in_books') }}</th>
                <th v-if="canManage" class="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody class="divide-y divide-line">
              <tr v-for="l in lines" :key="l.id" :class="l.status === 'unmatched' ? 'bg-warning-soft/30' : ''">
                <td class="px-4 py-2 whitespace-nowrap">{{ format.date(l.date) }}</td>
                <td class="px-4 py-2">
                  <bdi>{{ l.description }}</bdi>
                  <span v-if="l.reference" class="text-ink-soft">
                    · <bdi>{{ l.reference }}</bdi></span
                  >
                </td>
                <td class="px-4 py-2 text-end tabular-nums" dir="ltr">{{ Number(l.amount) < 0 ? amount(-Number(l.amount)) : '' }}</td>
                <td class="px-4 py-2 text-end tabular-nums" dir="ltr">{{ Number(l.amount) > 0 ? amount(l.amount) : '' }}</td>
                <td class="px-4 py-2">
                  <AppBadge :tone="statusTone[l.status]">
                    {{
                      l.status === 'posted' ? t(`accounting.bank.posted_as.${l.posted_as}`) : t(`accounting.bank.line_statuses.${l.status}`)
                    }}
                  </AppBadge>
                  <RouterLink
                    v-if="l.entry_id"
                    :to="{ name: 'accounting.journal', params: { id: l.entry_id } }"
                    class="ms-2 text-primary hover:underline"
                  >
                    {{ l.entry_code }}
                  </RouterLink>
                  <span v-if="l.book_date && l.book_date !== l.date" class="ms-1 text-xs text-ink-soft">{{
                    format.date(l.book_date)
                  }}</span>
                </td>
                <td v-if="canManage" class="px-4 py-2 text-end whitespace-nowrap">
                  <template v-if="l.status === 'unmatched'">
                    <AppButton size="sm" :icon="Link2" :disabled="busy" @click="startMatch(l)">{{ t('accounting.bank.match') }}</AppButton>
                    <AppButton size="sm" class="ms-1" :disabled="busy" @click="postAs(l)">
                      {{ Number(l.amount) < 0 ? t('accounting.bank.post_fee') : t('accounting.bank.post_interest') }}
                    </AppButton>
                  </template>
                  <AppButton v-else size="sm" :icon="Unlink" :disabled="busy" @click="unmatch(l)">
                    {{ l.status === 'posted' ? t('accounting.bank.take_back') : t('accounting.bank.unmatch') }}
                  </AppButton>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </AppCard>
    </template>

    <AppDialog
      :open="!!matching"
      :title="t('accounting.bank.match_title')"
      size="lg"
      @update:open="(v: boolean) => !v && (matching = null)"
    >
      <template v-if="matching">
        <p class="mb-3 text-sm">
          {{ format.date(matching.date) }} · <bdi>{{ matching.description }}</bdi> ·
          <strong class="tabular-nums" dir="ltr">{{ amount(matching.amount) }}</strong>
        </p>
        <div v-if="loadingCandidates" class="py-8 text-center"><AppSpinner /></div>
        <p v-else-if="!candidates.length" class="text-sm text-ink-soft">{{ t('accounting.bank.no_candidates') }}</p>
        <ul v-else class="divide-y divide-line rounded-lg border border-line">
          <li v-for="c in candidates" :key="c.id" class="flex items-center justify-between gap-3 px-3 py-2 text-sm">
            <span>
              {{ format.date(c.date) }} · <span class="tabular-nums">{{ c.code }}</span>
              <span v-if="c.memo" class="text-ink-soft">
                · <bdi>{{ c.memo }}</bdi></span
              >
            </span>
            <AppButton size="sm" variant="primary" @click="match(c)">{{ t('accounting.bank.match') }}</AppButton>
          </li>
        </ul>
      </template>
    </AppDialog>
  </div>
</template>
