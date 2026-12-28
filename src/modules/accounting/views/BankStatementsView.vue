<script setup lang="ts">
import { Upload } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { errorMessage, validationErrors } from '@/app/http'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import AccountingTabs from '../components/AccountingTabs.vue'
import { accountingApi, type BankStatementRow } from '../api'
import { fieldErrors, useBooks } from '../shared'
import { readStatement, type StatementRead } from '../statementCsv'

/** Bank statements imported for the cash and bank accounts, and how far each is reconciled. */
const { t } = useI18n()
const toast = useToast()
const format = useFormat()
const router = useRouter()
const session = useSession()
const { local, amount } = useBooks()
const canManage = computed(() => session.can('accounting.manage'))

const rows = ref<BankStatementRow[]>([])
const accounts = ref<{ id: string; code: string; name_en: string; name_ar: string | null }[]>([])
const accountId = ref('')
const loading = ref(false)

async function load(): Promise<void> {
  loading.value = true
  try {
    const result = await accountingApi.bankStatements({ account_id: accountId.value })
    rows.value = result.data
    accounts.value = result.accounts
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    loading.value = false
  }
}
watch(accountId, () => load())
onMounted(load)

const statusTone = { open: 'warning', reconciled: 'success', cancelled: 'danger' } as const

// ---- Import -------------------------------------------------------------------------------------
const open = ref(false)
const saving = ref(false)
const errors = ref<Record<string, string>>({})
const read = ref<StatementRead | null>(null)
const fileName = ref('')
const form = reactive({ account_id: '', period_from: '', period_to: '', opening_balance: '', closing_balance: '', reference: '' })

const linesTotal = computed(() => (read.value?.lines ?? []).reduce((s, l) => s + Math.round(Number(l.amount) * 100), 0) / 100)
/** What the closing balance should be from the opening and the lines; the import refuses nothing, reconciling checks it. */
const expectedClosing = computed(() => (form.opening_balance === '' ? null : Number(form.opening_balance) + linesTotal.value))
const closingOff = computed(
  () =>
    expectedClosing.value !== null &&
    form.closing_balance !== '' &&
    Math.round((expectedClosing.value - Number(form.closing_balance)) * 100) !== 0,
)

function start(): void {
  Object.assign(form, {
    account_id: accountId.value || accounts.value[0]?.id || '',
    period_from: '',
    period_to: '',
    opening_balance: '',
    closing_balance: '',
    reference: '',
  })
  read.value = null
  fileName.value = ''
  errors.value = {}
  open.value = true
}

async function pick(event: Event): Promise<void> {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  fileName.value = file.name
  read.value = readStatement(await file.text())
  const dates = read.value.lines.map((l) => l.date).sort()
  if (dates.length) {
    form.period_from ||= dates[0]!
    form.period_to ||= dates[dates.length - 1]!
  }
  errors.value = {}
}

async function save(): Promise<void> {
  if (!read.value?.lines.length) {
    errors.value = { lines: t('accounting.bank.no_lines') }
    return
  }
  saving.value = true
  errors.value = {}
  try {
    const id = await accountingApi.importStatement({ ...form, reference: form.reference.trim() || null, lines: read.value.lines })
    open.value = false
    toast.success(t('accounting.bank.imported'))
    await router.push({ name: 'accounting.bank_statement', params: { id } })
  } catch (error) {
    const fields = fieldErrors(error, validationErrors)
    if (fields) {
      errors.value = fields
      const line = Object.keys(fields).find((k) => k.startsWith('lines.'))
      if (line) errors.value.lines = t('accounting.bank.line_error', { row: Number(line.split('.')[1]) + 1, error: fields[line] })
    } else toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div>
    <PageHeader :title="t('nav.accounting')">
      <template v-if="canManage" #actions>
        <AppButton variant="primary" :icon="Upload" @click="start">{{ t('accounting.bank.import') }}</AppButton>
      </template>
    </PageHeader>
    <AccountingTabs />

    <p class="mb-4 text-sm text-ink-soft">{{ t('accounting.bank.hint') }}</p>
    <div class="mb-4 flex flex-wrap items-end gap-3 text-sm">
      <label class="grid gap-1">
        <span class="text-xs text-ink-soft">{{ t('accounting.account') }}</span>
        <select v-model="accountId" class="h-10 rounded-lg border border-line bg-surface px-3">
          <option value="">{{ t('accounting.all') }}</option>
          <option v-for="a in accounts" :key="a.id" :value="a.id">{{ a.code }} {{ local(a.name_en, a.name_ar) }}</option>
        </select>
      </label>
    </div>

    <AppCard :padded="false">
      <div v-if="loading" class="py-12 text-center"><AppSpinner /></div>
      <p v-else-if="!rows.length" class="p-6 text-center text-sm text-ink-soft">{{ t('accounting.bank.none') }}</p>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="border-b border-line bg-surface-muted/60 text-xs font-semibold tracking-wide text-ink-soft uppercase">
            <tr>
              <th class="px-4 py-2.5 text-start">{{ t('accounting.bank.statement') }}</th>
              <th class="px-4 py-2.5 text-start">{{ t('accounting.account') }}</th>
              <th class="px-4 py-2.5 text-start">{{ t('accounting.bank.period') }}</th>
              <th class="px-4 py-2.5 text-end">{{ t('accounting.bank.opening') }}</th>
              <th class="px-4 py-2.5 text-end">{{ t('accounting.bank.closing') }}</th>
              <th class="px-4 py-2.5 text-start">{{ t('accounting.bank.status') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr v-for="r in rows" :key="r.id" class="hover:bg-surface-muted/40">
              <td class="px-4 py-2.5">
                <RouterLink
                  :to="{ name: 'accounting.bank_statement', params: { id: r.id } }"
                  class="font-medium text-primary hover:underline"
                >
                  {{ r.code }}
                </RouterLink>
                <span v-if="r.reference" class="ms-1 text-ink-soft"
                  >· <bdi>{{ r.reference }}</bdi></span
                >
              </td>
              <td class="px-4 py-2.5">{{ r.account_code }} {{ local(r.account_name_en, r.account_name_ar) }}</td>
              <td class="px-4 py-2.5 whitespace-nowrap">{{ format.date(r.period_from) }} – {{ format.date(r.period_to) }}</td>
              <td class="px-4 py-2.5 text-end tabular-nums" dir="ltr">{{ amount(r.opening_balance) }}</td>
              <td class="px-4 py-2.5 text-end tabular-nums" dir="ltr">{{ amount(r.closing_balance) }}</td>
              <td class="px-4 py-2.5">
                <AppBadge :tone="statusTone[r.status]">{{ t(`accounting.bank.statuses.${r.status}`) }}</AppBadge>
                <span v-if="r.status === 'open' && r.unmatched" class="ms-2 text-xs text-ink-soft">
                  {{ t('accounting.bank.to_match', { count: r.unmatched }) }}
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </AppCard>

    <AppDialog v-model:open="open" :title="t('accounting.bank.import')" size="lg">
      <p class="mb-4 text-sm text-ink-soft">{{ t('accounting.bank.import_hint') }}</p>
      <form id="statement-form" class="grid gap-4 sm:grid-cols-2 [&>*]:min-w-0" @submit.prevent="save">
        <label class="grid gap-1.5 sm:col-span-2">
          <span class="text-sm font-medium text-ink-soft">{{ t('accounting.account') }} <span class="text-danger">*</span></span>
          <select
            v-model="form.account_id"
            name="account_id"
            class="h-10 rounded-lg border bg-surface px-3 text-sm"
            :class="errors.account_id ? 'border-danger' : 'border-line'"
          >
            <option value="">{{ t('accounting.pick_account') }}</option>
            <option v-for="a in accounts" :key="a.id" :value="a.id">{{ a.code }} {{ local(a.name_en, a.name_ar) }}</option>
          </select>
          <span v-if="errors.account_id" class="text-xs text-danger">{{ errors.account_id }}</span>
        </label>
        <label class="grid gap-1.5 sm:col-span-2">
          <span class="text-sm font-medium text-ink-soft">{{ t('accounting.bank.file') }} <span class="text-danger">*</span></span>
          <input type="file" accept=".csv,text/csv" class="text-sm" data-test="statement-file" @change="pick" />
          <span v-if="read && read.missing.length" class="text-xs text-danger">
            {{ t('accounting.bank.missing_columns', { columns: read.missing.map((c) => t(`accounting.bank.column_${c}`)).join('، ') }) }}
          </span>
          <span v-else-if="read" class="text-xs text-ink-soft" data-test="statement-read">
            {{ t('accounting.bank.read', { count: read.lines.length, total: amount(linesTotal) }) }}
            <template v-if="read.skipped.length">
              ·
              <span class="text-warning">{{ t('accounting.bank.skipped', { rows: read.skipped.map((s) => s.row).join(', ') }) }}</span>
            </template>
          </span>
          <span v-if="errors.lines" class="text-xs text-danger">{{ errors.lines }}</span>
        </label>
        <AppInput v-model="form.period_from" type="date" :label="t('accounting.bank.from')" :error="errors.period_from" required />
        <AppInput v-model="form.period_to" type="date" :label="t('accounting.bank.to')" :error="errors.period_to" required />
        <AppInput
          v-model="form.opening_balance"
          type="number"
          step="0.01"
          :label="t('accounting.bank.opening')"
          :error="errors.opening_balance"
          required
          dir="ltr"
        />
        <AppInput
          v-model="form.closing_balance"
          type="number"
          step="0.01"
          :label="t('accounting.bank.closing')"
          :error="errors.closing_balance"
          :hint="expectedClosing !== null && read ? t('accounting.bank.expected', { amount: amount(expectedClosing) }) : undefined"
          required
          dir="ltr"
        />
        <p v-if="closingOff" class="text-sm text-warning sm:col-span-2" data-test="closing-off">{{ t('accounting.bank.closing_off') }}</p>
        <AppInput v-model="form.reference" :label="t('accounting.bank.reference')" :error="errors.reference" class="sm:col-span-2" />
        <p v-if="fileName" class="text-xs text-ink-soft sm:col-span-2">
          <bdi>{{ fileName }}</bdi>
        </p>
      </form>
      <template #footer>
        <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" type="submit" form="statement-form" :loading="saving">{{ t('accounting.bank.import') }}</AppButton>
      </template>
    </AppDialog>
  </div>
</template>
