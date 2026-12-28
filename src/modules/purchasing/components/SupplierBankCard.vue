<script setup lang="ts">
import { Landmark } from 'lucide-vue-next'
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { purchasingApi, type BankChange, type SupplierBank } from '../api'
import { formErrors } from '../shared'

/**
 * Where a supplier is paid. New details are asked for by one person and approved by another;
 * until then the old details stay and nothing is paid to the supplier.
 */
const props = defineProps<{ supplierId: string }>()
const { t } = useI18n()
const format = useFormat()
const toast = useToast()
const session = useSession()

const bank = ref<SupplierBank | null>(null)
const changes = ref<BankChange[]>([])
const pending = computed(() => changes.value.find((c) => c.status === 'pending') ?? null)
const asking = ref(false)
const saving = ref(false)
const form = reactive<SupplierBank>({ bank_name: '', iban: '', account_name: '' })
const errors = ref<Record<string, string>>({})

/** Whoever asked for the change may withdraw it; anyone else approves or rejects it. */
const mine = computed(() => !!pending.value && pending.value.requested_by_id === session.user?.id)
const canDecide = computed(() => !!pending.value && session.can('purchasing.approve') && !mine.value)

/** The details in the order they are shown, each under its own label. */
const rows = (details: SupplierBank) => [
  { key: 'bank_name', value: details.bank_name },
  { key: 'iban', value: details.iban },
  { key: 'account_name', value: details.account_name },
]
/** A name kept apart from the text around it, so Arabic and English do not run into each other. */
const isolate = (text: string) => `\u2068${text}\u2069`

async function load(): Promise<void> {
  ;[bank.value, changes.value] = await Promise.all([
    purchasingApi.supplierBank(props.supplierId),
    purchasingApi.bankChanges(props.supplierId),
  ])
}

function startChange(): void {
  Object.assign(form, { bank_name: bank.value?.bank_name ?? '', iban: '', account_name: bank.value?.account_name ?? '' })
  errors.value = {}
  asking.value = true
}

async function ask(): Promise<void> {
  saving.value = true
  try {
    await purchasingApi.askBankChange(props.supplierId, form)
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
      <!-- One detail per row, so the IBAN always sits under its own label (in Arabic too). -->
      <dl v-if="bank.iban" class="grid gap-3 text-sm" data-test="bank-details">
        <div v-for="row in rows(bank)" :key="row.key">
          <dt class="text-xs text-muted">{{ t(`purchasing.bank.${row.key}`) }}</dt>
          <dd :class="row.key === 'iban' ? 'font-mono break-all' : ''" :dir="row.key === 'iban' ? 'ltr' : 'auto'" class="text-start">
            {{ row.value || '—' }}
          </dd>
        </div>
      </dl>
      <p v-else class="text-sm text-muted">{{ t('purchasing.bank.none') }}</p>

      <div v-if="pending" class="mt-4 rounded-lg border border-warning/40 bg-warning-soft p-3 text-sm" role="status">
        <p class="font-medium">{{ t('purchasing.bank.waiting') }}</p>
        <dl class="mt-2 grid gap-2">
          <div v-for="row in rows(pending)" :key="row.key">
            <dt class="text-xs text-muted">{{ t(`purchasing.bank.${row.key}`) }}</dt>
            <dd :class="row.key === 'iban' ? 'font-mono break-all' : ''" :dir="row.key === 'iban' ? 'ltr' : 'auto'" class="text-start">
              {{ row.value || '—' }}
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
        {{ bank.iban ? t('purchasing.bank.change') : t('purchasing.bank.add') }}
      </AppButton>

      <details v-if="changes.some((c) => c.status !== 'pending')" class="mt-4 text-sm">
        <summary class="cursor-pointer text-xs text-muted">{{ t('purchasing.bank.history') }}</summary>
        <ul class="mt-2 space-y-1.5">
          <li v-for="c in changes.filter((c) => c.status !== 'pending')" :key="c.id" class="text-xs">
            <AppBadge :tone="c.status === 'approved' ? 'success' : c.status === 'rejected' ? 'danger' : 'neutral'">{{
              t(`purchasing.bank.status.${c.status}`)
            }}</AppBadge>
            <span class="ms-2 font-mono" dir="ltr">{{ c.iban }}</span>
            · {{ t('purchasing.bank.asked_by', { name: isolate(c.requested_by ?? '—'), when: format.dateTime(c.requested_at) }) }}
            <template v-if="c.decided_by"> · {{ t('purchasing.bank.decided_by', { name: c.decided_by }) }}</template>
            <template v-if="c.decision_note"> · {{ c.decision_note }}</template>
          </li>
        </ul>
      </details>
    </template>

    <AppDialog v-model:open="asking" :title="bank?.iban ? t('purchasing.bank.change') : t('purchasing.bank.add')">
      <form class="grid gap-3" novalidate @submit.prevent="ask">
        <p class="text-sm text-muted">{{ t('purchasing.bank.needs_approval') }}</p>
        <AppInput v-model="form.bank_name" :label="t('purchasing.bank.bank_name')" :error="errors.bank_name" />
        <AppInput
          v-model="form.iban"
          :label="t('purchasing.bank.iban')"
          dir="ltr"
          required
          placeholder="SA00 0000 0000 0000 0000 0000"
          :error="errors.iban"
        />
        <AppInput v-model="form.account_name" :label="t('purchasing.bank.account_name')" :error="errors.account_name" />
        <div class="flex justify-end gap-2">
          <AppButton @click="asking = false">{{ t('common.cancel') }}</AppButton>
          <AppButton type="submit" variant="primary" :loading="saving">{{ t('purchasing.bank.send') }}</AppButton>
        </div>
      </form>
    </AppDialog>
  </AppCard>
</template>
