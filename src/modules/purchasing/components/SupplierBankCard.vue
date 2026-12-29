<script setup lang="ts">
import { Landmark } from 'lucide-vue-next'
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { purchasingApi, type Bank, type BankChange, type SupplierBank } from '../api'
import { formErrors } from '../shared'

/**
 * Where a supplier is paid: a bank operating in Saudi Arabia, its IBAN and the account name; for a
 * supplier abroad, the bank typed with a foreign IBAN or an account number and SWIFT code. New
 * details are asked for by one person and approved by another; until then the old details stay
 * and nothing is paid to the supplier.
 */
const props = defineProps<{ supplierId: string }>()
const { t, locale } = useI18n()
const format = useFormat()
const toast = useToast()
const session = useSession()

const bank = ref<SupplierBank | null>(null)
const banks = ref<Bank[]>([])
const changes = ref<BankChange[]>([])
const pending = computed(() => changes.value.find((c) => c.status === 'pending') ?? null)
const asking = ref(false)
const saving = ref(false)
const blank = (): SupplierBank => ({
  bank_abroad: false,
  bank_code: null,
  bank_name: '',
  iban: '',
  account_number: '',
  swift: '',
  account_name: '',
})
const form = reactive<SupplierBank>(blank())
const errors = ref<Record<string, string>>({})

/** Whoever asked for the change may withdraw it; anyone else approves or rejects it. */
const mine = computed(() => !!pending.value && pending.value.requested_by_id === session.user?.id)
const canDecide = computed(() => !!pending.value && session.can('purchasing.approve') && !mine.value)

const bankName = (d: SupplierBank): string | null => {
  const listed = banks.value.find((b) => b.key === d.bank_code)
  return listed ? (locale.value === 'ar' ? listed.name_ar : listed.name_en) : d.bank_name
}
const hasAccount = (d: SupplierBank) => !!(d.iban || d.account_number)
/** An account started but not finished: it is paid only once completed and approved. */
const incomplete = computed(() => !!bank.value && hasAccount(bank.value) && !(bank.value.bank_name && bank.value.account_name))

/** The details in the order they are shown, each under its own label. */
const rows = (d: SupplierBank) =>
  [
    { key: 'bank_name', value: bankName(d), code: false },
    { key: 'iban', value: d.iban, code: true },
    { key: 'account_number', value: d.account_number, code: true },
    { key: 'swift', value: d.swift, code: true },
    { key: 'account_name', value: d.account_name, code: false },
  ].filter((r) => r.value || ['bank_name', 'account_name'].includes(r.key) || (r.key === 'iban' && !d.account_number))
/** A name kept apart from the text around it, so Arabic and English do not run into each other. */
const isolate = (text: string) => `\u2068${text}\u2069`

const bankOptions = computed(() => {
  const groups: Bank['type'][] = ['local', 'digital', 'foreign']
  return groups.flatMap((type) =>
    banks.value
      .filter((b) => b.type === type)
      .map((b) => ({
        value: b.key,
        label: `${locale.value === 'ar' ? b.name_ar : b.name_en}${type === 'foreign' ? ` · ${t('purchasing.bank.foreign')}` : ''}`,
      })),
  )
})

async function load(): Promise<void> {
  ;[bank.value, changes.value] = await Promise.all([
    purchasingApi.supplierBank(props.supplierId),
    purchasingApi.bankChanges(props.supplierId),
  ])
  if (!banks.value.length) banks.value = await purchasingApi.banks().catch(() => [])
}

function startChange(): void {
  const current = bank.value
  Object.assign(form, blank(), {
    bank_abroad: current?.bank_abroad ?? false,
    bank_code: current?.bank_code ?? null,
    bank_name: current?.bank_code ? '' : (current?.bank_name ?? ''),
    account_name: current?.account_name ?? '',
  })
  errors.value = {}
  asking.value = true
}

async function ask(): Promise<void> {
  saving.value = true
  const text = (v: string | null) => (v ?? '').trim() || null
  try {
    await purchasingApi.askBankChange(props.supplierId, {
      bank_abroad: form.bank_abroad,
      bank_code: form.bank_code || null,
      bank_name: form.bank_abroad ? text(form.bank_name) : null,
      iban: text(form.iban),
      account_number: form.bank_abroad ? text(form.account_number) : null,
      swift: form.bank_abroad ? text(form.swift) : null,
      account_name: text(form.account_name),
    })
    asking.value = false
    toast.success(t('purchasing.bank.asked'))
    await load()
  } catch (error) {
    errors.value = formErrors(error, t('common.something_wrong'), toast.error)
  } finally {
    saving.value = false
  }
}

async function act(run: () => Promise<unknown>, done: string): Promise<void> {
  saving.value = true
  try {
    await run()
    toast.success(done)
    await load()
  } catch (error) {
    formErrors(error, t('common.something_wrong'), toast.error)
  } finally {
    saving.value = false
  }
}

watch(() => props.supplierId, load, { immediate: true })
</script>

<template>
  <AppCard :title="t('purchasing.bank.title')">
    <template v-if="bank">
      <!-- One detail per row, each value under its own label: the value is isolated (bdi) so an
           IBAN or an English name stays on the label's side in Arabic. -->
      <dl v-if="hasAccount(bank)" class="grid gap-3 text-sm" data-test="bank-details">
        <div v-for="row in rows(bank)" :key="row.key">
          <dt class="text-xs text-muted">{{ t(`purchasing.bank.${row.key}`) }}</dt>
          <dd class="text-start">
            <bdi :class="row.code ? 'font-mono break-all' : ''" :dir="row.code ? 'ltr' : 'auto'">{{ row.value || '—' }}</bdi>
          </dd>
        </div>
      </dl>
      <p v-else class="text-sm text-muted">{{ t('purchasing.bank.none') }}</p>
      <p v-if="incomplete && !pending" class="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">
        {{ t('purchasing.bank.incomplete') }}
      </p>

      <div v-if="pending" class="mt-4 rounded-lg border border-warning/40 bg-warning-soft p-3 text-sm" role="status">
        <p class="font-medium">{{ t('purchasing.bank.waiting') }}</p>
        <dl class="mt-2 grid gap-2">
          <div v-for="row in rows(pending)" :key="row.key">
            <dt class="text-xs text-muted">{{ t(`purchasing.bank.${row.key}`) }}</dt>
            <dd class="text-start">
              <bdi :class="row.code ? 'font-mono break-all' : ''" :dir="row.code ? 'ltr' : 'auto'">{{ row.value || '—' }}</bdi>
            </dd>
          </div>
        </dl>
        <p class="mt-2 text-xs text-muted">
          {{ t('purchasing.bank.asked_by', { name: isolate(pending.requested_by ?? '—'), when: format.dateTime(pending.requested_at) }) }}
        </p>
        <p class="mt-1 text-xs text-muted">{{ t('purchasing.bank.paused') }}</p>
        <div class="mt-3 flex flex-wrap gap-2">
          <template v-if="canDecide">
            <AppButton
              size="sm"
              variant="primary"
              :loading="saving"
              @click="act(() => purchasingApi.decideBankChange(pending!.id, true), t('purchasing.bank.approved'))"
            >
              {{ t('purchasing.bank.approve') }}
            </AppButton>
            <AppButton
              size="sm"
              :loading="saving"
              @click="act(() => purchasingApi.decideBankChange(pending!.id, false), t('purchasing.bank.rejected'))"
            >
              {{ t('purchasing.bank.reject') }}
            </AppButton>
          </template>
          <AppButton
            v-if="mine"
            size="sm"
            variant="ghost"
            :loading="saving"
            @click="act(() => purchasingApi.cancelBankChange(pending!.id), t('purchasing.bank.withdrawn'))"
          >
            {{ t('purchasing.bank.withdraw') }}
          </AppButton>
        </div>
      </div>
      <AppButton v-else-if="session.can('accounting.manage')" class="mt-4" size="sm" :icon="Landmark" @click="startChange">
        {{ hasAccount(bank) ? (incomplete ? t('purchasing.bank.complete') : t('purchasing.bank.change')) : t('purchasing.bank.add') }}
      </AppButton>

      <details v-if="changes.some((c) => c.status !== 'pending')" class="mt-4 text-sm">
        <summary class="cursor-pointer text-xs text-muted">{{ t('purchasing.bank.history') }}</summary>
        <ul class="mt-2 space-y-1.5">
          <li v-for="c in changes.filter((c) => c.status !== 'pending')" :key="c.id" class="text-xs">
            <AppBadge :tone="c.status === 'approved' ? 'success' : c.status === 'rejected' ? 'danger' : 'neutral'">{{
              t(`purchasing.bank.status.${c.status}`)
            }}</AppBadge>
            <bdi class="ms-2 font-mono" dir="ltr">{{ c.iban ?? c.account_number }}</bdi>
            · {{ t('purchasing.bank.asked_by', { name: isolate(c.requested_by ?? '—'), when: format.dateTime(c.requested_at) }) }}
            <template v-if="c.decided_by"> · {{ t('purchasing.bank.decided_by', { name: c.decided_by }) }}</template>
            <template v-if="c.decision_note"> · {{ c.decision_note }}</template>
          </li>
        </ul>
      </details>
    </template>

    <AppDialog v-model:open="asking" :title="bank && hasAccount(bank) ? t('purchasing.bank.change') : t('purchasing.bank.add')">
      <form class="grid gap-3" novalidate @submit.prevent="ask">
        <p class="text-sm text-muted">{{ t('purchasing.bank.needs_approval') }}</p>
        <AppCheckbox v-model="form.bank_abroad" :label="t('purchasing.bank.abroad')" :description="t('purchasing.bank.abroad_hint')" />
        <AppSelect
          v-if="!form.bank_abroad"
          v-model="form.bank_code"
          :label="t('purchasing.bank.bank_name')"
          :placeholder="t('purchasing.bank.choose')"
          :options="bankOptions"
          :error="errors.bank_code"
          required
        />
        <AppInput
          v-else
          v-model="form.bank_name"
          :label="t('purchasing.bank.bank_name')"
          :hint="t('purchasing.bank.bank_typed_hint')"
          :error="errors.bank_name"
          required
        />
        <AppInput
          v-model="form.iban"
          :label="t('purchasing.bank.iban')"
          dir="ltr"
          :required="!form.bank_abroad"
          :placeholder="form.bank_abroad ? '' : 'SA00 0000 0000 0000 0000 0000'"
          :hint="form.bank_abroad ? t('purchasing.bank.iban_or_account') : t('purchasing.bank.iban_hint')"
          :error="errors.iban"
        />
        <div v-if="form.bank_abroad" class="grid gap-3 sm:grid-cols-2">
          <AppInput v-model="form.account_number" :label="t('purchasing.bank.account_number')" dir="ltr" :error="errors.account_number" />
          <AppInput v-model="form.swift" :label="t('purchasing.bank.swift')" dir="ltr" placeholder="RJHISARI" :error="errors.swift" />
        </div>
        <AppInput v-model="form.account_name" :label="t('purchasing.bank.account_name')" :error="errors.account_name" required />
        <div class="flex justify-end gap-2">
          <AppButton @click="asking = false">{{ t('common.cancel') }}</AppButton>
          <AppButton type="submit" variant="primary" :loading="saving">{{ t('purchasing.bank.send') }}</AppButton>
        </div>
      </form>
    </AppDialog>
  </AppCard>
</template>
