<script setup lang="ts">
import { halalas, sar, text, total } from '@/app/money'
import { Plus, Trash2 } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppInput from '@/components/ui/AppInput.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { errorMessage, validationErrors } from '@/app/http'
import { useToast } from '@/composables/useToast'
import { useBookingBranch } from '@/modules/bookings/useBookingBranch'
import AccountingTabs from '../components/AccountingTabs.vue'
import AccountSelect from '../components/AccountSelect.vue'
import PartySelect from '../components/PartySelect.vue'
import { accountingApi, type Account, type CostCenter, type PartyType } from '../api'
import { fieldErrors, today, useBooks } from '../shared'

/**
 * A journal entry entered by hand: an adjustment, or the opening balances. Each line may carry a
 * cost center; in a company-wide entry (no branch) each line can also say which branch it is for.
 */
const { t } = useI18n()
const toast = useToast()
const router = useRouter()
const { local, amount } = useBooks()
const { branches, load: loadBranches } = useBookingBranch()

type Line = {
  account_id: string | null
  memo: string
  debit: string
  credit: string
  branch_id: string
  cost_center_id: string
  party_id: string
}
const blank = (): Line => ({ account_id: null, memo: '', debit: '', credit: '', branch_id: '', cost_center_id: '', party_id: '' })

/** Accounts kept per party: a line on one names the client, supplier, employee or staff member it is for. */
const PARTY_OF: Record<string, PartyType> = {
  receivable: 'client',
  payable: 'supplier',
  employee_loans: 'employee',
  commission_payable: 'staff',
}
const partyOf = (line: Line): PartyType | null => {
  const key = accounts.value.find((a) => a.id === line.account_id)?.key
  return key ? (PARTY_OF[key] ?? null) : null
}
const form = reactive<{ date: string; kind: 'manual' | 'opening'; branch_id: string; reference: string; memo: string; lines: Line[] }>({
  date: today(),
  kind: 'manual',
  branch_id: '',
  reference: '',
  memo: '',
  lines: [blank(), blank()],
})
const accounts = ref<Account[]>([])
const costCenters = ref<CostCenter[]>([])
const companyWide = computed(() => form.branch_id === '')
const errors = ref<Record<string, string>>({})
const saving = ref(false)

onMounted(async () => {
  void loadBranches()
  try {
    ;[accounts.value, costCenters.value] = await Promise.all([
      accountingApi.accounts(),
      accountingApi.costCenters().then((list) => list.filter((c) => c.is_active)),
    ])
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  }
})

const totals = computed(() => ({
  debit: sar(total(form.lines.map((l) => l.debit))),
  credit: sar(total(form.lines.map((l) => l.credit))),
}))
/** Debits less credits, in halalas. */
const gap = computed(() => halalas(totals.value.debit) - halalas(totals.value.credit))
const difference = computed(() => sar(gap.value))

/** A line has one side: typing a debit clears the credit and the other way round. */
function typed(line: Line, side: 'debit' | 'credit'): void {
  if (Number(line[side]) > 0) line[side === 'debit' ? 'credit' : 'debit'] = ''
}
/** Fill the last empty line with what balances the entry. */
function balance(line: Line): void {
  if (!difference.value || Number(line.debit) || Number(line.credit)) return
  if (gap.value > 0) line.credit = text(gap.value)
  else line.debit = text(-gap.value)
}

async function save(): Promise<void> {
  errors.value = {}
  const lines = form.lines.filter((l) => l.account_id && (Number(l.debit) > 0 || Number(l.credit) > 0))
  if (lines.length < 2) {
    errors.value = { lines: t('accounting.journals.two_lines') }
    return
  }
  if (difference.value !== 0) {
    errors.value = { lines: t('accounting.journals.not_balanced', { amount: amount(Math.abs(difference.value)) }) }
    return
  }
  saving.value = true
  try {
    const entry = await accountingApi.createJournal({
      date: form.date,
      kind: form.kind,
      branch_id: form.branch_id || null,
      reference: form.reference || null,
      memo: form.memo || null,
      lines: lines.map((l) => ({
        account_id: l.account_id!,
        debit: Number(l.debit) || 0,
        credit: Number(l.credit) || 0,
        memo: l.memo || null,
        branch_id: companyWide.value ? l.branch_id || null : null,
        cost_center_id: l.cost_center_id || null,
        party_type: partyOf(l) && l.party_id ? partyOf(l) : null,
        party_id: partyOf(l) ? l.party_id || null : null,
      })),
    })
    toast.success(t('accounting.journals.saved', { code: entry.code }))
    await router.push({ name: 'accounting.journal', params: { id: entry.id } })
  } catch (error) {
    const fields = fieldErrors(error, validationErrors)
    if (fields)
      errors.value = { ...fields, lines: Object.entries(fields).find(([k]) => k.startsWith('lines') && !k.endsWith('party_id'))?.[1] ?? '' }
    else toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div>
    <PageHeader :title="t('accounting.journals.new')" />
    <AccountingTabs />

    <form class="grid gap-4 [&>*]:min-w-0" @submit.prevent="save">
      <AppCard>
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 [&>*]:min-w-0">
          <AppInput v-model="form.date" type="date" :max="today()" :label="t('accounting.date')" :error="errors.date" required />
          <label class="grid gap-1.5">
            <span class="text-sm font-medium text-ink-soft">{{ t('accounting.journals.kind') }}</span>
            <select v-model="form.kind" class="h-10 w-full min-w-0 truncate rounded-lg border border-line bg-surface px-3 text-sm">
              <option value="manual">{{ t('accounting.kinds.manual') }}</option>
              <option value="opening">{{ t('accounting.kinds.opening') }}</option>
            </select>
          </label>
          <label class="grid gap-1.5">
            <span class="text-sm font-medium text-ink-soft">{{ t('accounting.branch') }}</span>
            <select v-model="form.branch_id" class="h-10 w-full min-w-0 truncate rounded-lg border border-line bg-surface px-3 text-sm">
              <option value="">{{ t('accounting.no_branch') }}</option>
              <option v-for="b in branches" :key="b.id" :value="b.id">{{ local(b.name_en, b.name_ar) }}</option>
            </select>
          </label>
          <AppInput v-model="form.reference" :label="t('accounting.journals.reference')" :error="errors.reference" />
          <AppInput v-model="form.memo" :label="t('accounting.journals.memo')" :error="errors.memo" class="sm:col-span-2 lg:col-span-4" />
        </div>
        <p v-if="form.kind === 'opening'" class="mt-3 text-xs text-muted">{{ t('accounting.journals.opening_hint') }}</p>
      </AppCard>

      <AppCard :padded="false">
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="border-b border-line text-xs text-ink-soft">
              <tr>
                <th class="px-4 py-3 text-start font-medium" style="min-width: 16rem">{{ t('accounting.account') }}</th>
                <th class="px-4 py-3 text-start font-medium">{{ t('accounting.journals.memo') }}</th>
                <th v-if="companyWide" class="w-44 px-4 py-3 text-start font-medium">{{ t('accounting.branch') }}</th>
                <th class="w-44 px-4 py-3 text-start font-medium">{{ t('accounting.cost_center') }}</th>
                <th class="w-36 px-4 py-3 text-end font-medium">{{ t('accounting.debit') }}</th>
                <th class="w-36 px-4 py-3 text-end font-medium">{{ t('accounting.credit') }}</th>
                <th class="w-10" />
              </tr>
            </thead>
            <tbody class="divide-y divide-line">
              <tr v-for="(line, i) in form.lines" :key="i">
                <td class="px-4 py-2">
                  <AccountSelect v-model="line.account_id" :accounts="accounts" />
                  <PartySelect
                    v-if="partyOf(line)"
                    v-model="line.party_id"
                    :type="partyOf(line)!"
                    :invalid="!!errors[`lines.${i}.party_id`]"
                    class="mt-2"
                  />
                  <p v-if="errors[`lines.${i}.party_id`]" class="mt-1 text-xs text-danger">{{ errors[`lines.${i}.party_id`] }}</p>
                </td>
                <td class="px-4 py-2"><input v-model="line.memo" class="h-10 w-full rounded-lg border border-line bg-surface px-3" /></td>
                <td v-if="companyWide" class="px-4 py-2">
                  <select
                    v-model="line.branch_id"
                    class="h-10 w-full rounded-lg border border-line bg-surface px-2"
                    :aria-label="t('accounting.branch')"
                  >
                    <option value="">{{ t('accounting.no_branch') }}</option>
                    <option v-for="b in branches" :key="b.id" :value="b.id">{{ local(b.name_en, b.name_ar) }}</option>
                  </select>
                </td>
                <td class="px-4 py-2">
                  <select
                    v-model="line.cost_center_id"
                    class="h-10 w-full rounded-lg border border-line bg-surface px-2"
                    :aria-label="t('accounting.cost_center')"
                  >
                    <option value="">—</option>
                    <option v-for="c in costCenters" :key="c.id" :value="c.id">
                      {{ c.code ? `${c.code} · ` : '' }}{{ local(c.name_en, c.name_ar) }}
                    </option>
                  </select>
                </td>
                <td class="px-4 py-2">
                  <input
                    v-model="line.debit"
                    type="number"
                    min="0"
                    step="0.01"
                    dir="ltr"
                    class="h-10 w-full rounded-lg border border-line bg-surface px-3 text-end tabular-nums"
                    @input="typed(line, 'debit')"
                    @focus="balance(line)"
                  />
                </td>
                <td class="px-4 py-2">
                  <input
                    v-model="line.credit"
                    type="number"
                    min="0"
                    step="0.01"
                    dir="ltr"
                    class="h-10 w-full rounded-lg border border-line bg-surface px-3 text-end tabular-nums"
                    @input="typed(line, 'credit')"
                  />
                </td>
                <td class="pe-2">
                  <button
                    v-if="form.lines.length > 2"
                    type="button"
                    class="rounded p-1.5 text-muted hover:bg-danger-soft hover:text-danger"
                    :title="t('common.delete')"
                    @click="form.lines.splice(i, 1)"
                  >
                    <Trash2 class="size-4" />
                  </button>
                </td>
              </tr>
            </tbody>
            <tfoot class="border-t-2 border-line">
              <tr>
                <td class="px-4 py-3">
                  <AppButton size="sm" :icon="Plus" @click="form.lines.push(blank())">{{ t('accounting.add_line') }}</AppButton>
                </td>
                <td :colspan="companyWide ? 3 : 2" class="px-4 py-3 text-end font-semibold">{{ t('accounting.total') }}</td>
                <td class="px-4 py-3 text-end font-semibold tabular-nums">{{ amount(totals.debit) }}</td>
                <td class="px-4 py-3 text-end font-semibold tabular-nums">{{ amount(totals.credit) }}</td>
                <td />
              </tr>
              <tr v-if="difference !== 0">
                <td :colspan="companyWide ? 7 : 6" class="px-4 pb-3 text-end text-sm text-warning">
                  {{ t('accounting.journals.difference', { amount: amount(Math.abs(difference)) }) }}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </AppCard>

      <p v-if="errors.lines" class="text-sm text-danger">{{ errors.lines }}</p>
      <div class="flex justify-end gap-2">
        <AppButton :to="{ name: 'accounting.journals' }">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" type="submit" :loading="saving">{{ t('accounting.journals.post') }}</AppButton>
      </div>
    </form>
  </div>
</template>
