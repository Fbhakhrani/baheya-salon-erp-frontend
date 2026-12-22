<script setup lang="ts">
import { Check, Copy, Gift, Wallet } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage, validationErrors } from '@/app/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import { useFormat } from '@/composables/useFormat'
import { useLocalName } from '@/composables/useLocalName'
import { useToast } from '@/composables/useToast'
import { bookingsApi } from '@/modules/bookings/api'
import { compensableLines } from '@/modules/bookings/deskRules'
import type { CompensationKind, CompensationResult } from '@/modules/bookings/types'
import type { DeskVisit } from '@/types/api'

/**
 * The client was not happy with a visit. The supervisor ticks the services she was unhappy with
 * and gives her the same services again on a voucher, or money in her wallet up to what she paid.
 * Whoever did those services earns no commission on them.
 */
const open = defineModel<boolean>('open', { required: true })

const props = defineProps<{ visit: DeskVisit | null }>()

const emit = defineEmits<{ done: [result: CompensationResult] }>()

const { t } = useI18n()
const toast = useToast()
const { money } = useFormat()
const local = useLocalName()

const lines = computed(() => (props.visit ? compensableLines(props.visit) : []))
const chosen = ref<string[]>([])
const kind = ref<CompensationKind>('voucher')
const amount = ref('')
const reason = ref('')
const errors = ref<Record<string, string>>({})
const saving = ref(false)
/** Once done: what she was given, shown until the supervisor closes it (the voucher code to hand over). */
const result = ref<CompensationResult | null>(null)
const copied = ref(false)

watch(open, (now) => {
  if (!now) return
  result.value = null
  copied.value = false
  chosen.value = lines.value.map((l) => l.id)
  kind.value = 'voucher'
  amount.value = ''
  reason.value = ''
  errors.value = {}
})

const hasClient = computed(() => !!props.visit?.client)
/** What she paid for the chosen services: the most that can go into her wallet. */
const paid = computed(() => lines.value.filter((l) => chosen.value.includes(l.id)).reduce((sum, l) => sum + Number(l.price || 0), 0))
const canSave = computed(
  () =>
    chosen.value.length > 0 &&
    reason.value.trim().length >= 3 &&
    (kind.value === 'voucher' || (hasClient.value && Number(amount.value) > 0 && Number(amount.value) <= paid.value + 0.0001)),
)

async function copy(): Promise<void> {
  if (!result.value?.voucher) return
  try {
    await navigator.clipboard.writeText(result.value.voucher.code)
    copied.value = true
  } catch {
    copied.value = false
  }
}

function toggle(id: string): void {
  chosen.value = chosen.value.includes(id) ? chosen.value.filter((x) => x !== id) : [...chosen.value, id]
}

async function save(): Promise<void> {
  if (!props.visit || !canSave.value) return
  saving.value = true
  errors.value = {}
  try {
    const made = await bookingsApi.compensate(props.visit.id, {
      lines: chosen.value,
      kind: kind.value,
      amount: kind.value === 'wallet' ? String(amount.value).trim() : null,
      reason: reason.value.trim(),
    })
    // Stays open on the result: the voucher code is what the client needs to come back with.
    if (made.kind === 'wallet') toast.success(t('desk.compensate.done_wallet', { amount: money(made.amount) }))
    result.value = made
    emit('done', made)
  } catch (e) {
    const v = validationErrors(e)
    if (v) {
      errors.value = Object.fromEntries(Object.entries(v.errors).map(([k, m]) => [k.split('.')[0]!, m[0] ?? '']))
      if (!['lines', 'kind', 'amount', 'reason'].some((k) => errors.value[k])) toast.error(v.message)
    } else {
      toast.error(errorMessage(e, t('common.something_wrong')))
    }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppDialog v-model:open="open" :title="t('desk.compensate.title')" size="md">
    <div v-if="result" class="grid gap-4 text-sm" data-test="compensate-result">
      <template v-if="result.voucher">
        <p class="text-ink-soft">{{ t('desk.compensate.result_voucher') }}</p>
        <div class="flex items-center justify-between gap-3 rounded-xl border border-primary bg-primary-soft px-4 py-3">
          <div>
            <div class="text-xs text-muted">{{ t('desk.compensate.voucher_code') }}</div>
            <div class="font-mono text-xl font-semibold tracking-wide text-ink select-all" dir="ltr" data-test="compensate-voucher-code">
              {{ result.voucher.code }}
            </div>
          </div>
          <AppButton size="sm" :icon="copied ? Check : Copy" @click="copy">{{
            copied ? t('desk.compensate.copied') : t('desk.compensate.copy')
          }}</AppButton>
        </div>
        <p class="text-xs text-muted">
          {{
            result.voucher.expires_on
              ? t('desk.compensate.result_how_until', { code: result.code, date: result.voucher.expires_on })
              : t('desk.compensate.result_how', { code: result.code })
          }}
        </p>
      </template>
      <p v-else class="text-ink-soft">{{ t('desk.compensate.result_wallet', { amount: money(result.amount), code: result.code }) }}</p>
      <p v-if="result.deducted_from_payroll > 0" class="rounded-lg bg-warning-soft px-3 py-2 text-xs text-ink-soft">
        {{ t('desk.compensate.payroll_note') }}
      </p>
    </div>
    <div v-else-if="visit" class="grid gap-5 text-sm" data-test="compensate-dialog">
      <p class="text-ink-soft">{{ t('desk.compensate.hint') }}</p>

      <fieldset class="grid gap-2">
        <legend class="mb-1.5 font-medium text-ink-soft">{{ t('desk.compensate.services') }}</legend>
        <label
          v-for="l in lines"
          :key="l.id"
          class="flex cursor-pointer items-center gap-3 rounded-lg border border-line px-3 py-2.5 hover:bg-surface-muted"
        >
          <input type="checkbox" class="size-4" :checked="chosen.includes(l.id)" @change="toggle(l.id)" />
          <span class="min-w-0 flex-1">
            <span class="block truncate font-medium text-ink">{{ local(l.service) }}</span>
            <span class="block truncate text-xs text-muted">{{ l.staff ? local(l.staff) : t('desk.compensate.no_staff') }}</span>
          </span>
          <span class="tabular-nums" dir="ltr">{{ money(l.price) }}</span>
        </label>
        <p v-if="errors.lines" class="text-xs text-danger">{{ errors.lines }}</p>
      </fieldset>

      <fieldset class="grid gap-2 sm:grid-cols-2">
        <legend class="mb-1.5 font-medium text-ink-soft">{{ t('desk.compensate.how') }}</legend>
        <label
          class="flex cursor-pointer gap-3 rounded-lg border px-3 py-3"
          :class="kind === 'voucher' ? 'border-primary bg-primary-soft' : 'border-line hover:bg-surface-muted'"
        >
          <input v-model="kind" type="radio" value="voucher" name="kind" class="mt-0.5" />
          <span>
            <span class="flex items-center gap-1.5 font-medium text-ink"><Gift class="size-4" />{{ t('desk.compensate.voucher') }}</span>
            <span class="mt-0.5 block text-xs text-muted">{{ t('desk.compensate.voucher_hint') }}</span>
          </span>
        </label>
        <label
          class="flex gap-3 rounded-lg border px-3 py-3"
          :class="[
            kind === 'wallet' ? 'border-primary bg-primary-soft' : 'border-line',
            hasClient ? 'cursor-pointer hover:bg-surface-muted' : 'cursor-not-allowed opacity-60',
          ]"
        >
          <input v-model="kind" type="radio" value="wallet" name="kind" class="mt-0.5" :disabled="!hasClient" />
          <span>
            <span class="flex items-center gap-1.5 font-medium text-ink"><Wallet class="size-4" />{{ t('desk.compensate.wallet') }}</span>
            <span class="mt-0.5 block text-xs text-muted">
              {{ hasClient ? t('desk.compensate.wallet_hint', { amount: money(paid) }) : t('desk.compensate.wallet_no_client') }}
            </span>
          </span>
        </label>
        <p v-if="errors.kind" class="text-xs text-danger sm:col-span-2">{{ errors.kind }}</p>
      </fieldset>

      <label v-if="kind === 'wallet'" class="block">
        <span class="mb-1.5 block font-medium text-ink-soft">{{ t('desk.compensate.amount') }}</span>
        <input
          v-model="amount"
          name="amount"
          type="number"
          step="0.01"
          min="0.01"
          :max="paid.toFixed(2)"
          dir="ltr"
          class="h-10 w-full rounded-lg border px-3"
          :class="errors.amount ? 'border-danger' : 'border-line'"
        />
        <span class="mt-1 block text-xs" :class="errors.amount ? 'text-danger' : 'text-muted'">
          {{ errors.amount || t('desk.compensate.amount_hint', { amount: money(paid) }) }}
        </span>
      </label>

      <label class="block">
        <span class="mb-1.5 block font-medium text-ink-soft">{{ t('desk.compensate.reason') }} <span class="text-danger">*</span></span>
        <textarea
          v-model="reason"
          name="reason"
          rows="2"
          maxlength="300"
          class="w-full rounded-lg border px-3 py-2"
          :class="errors.reason ? 'border-danger' : 'border-line'"
          :placeholder="t('desk.compensate.reason_placeholder')"
        />
        <span v-if="errors.reason" class="text-xs text-danger">{{ errors.reason }}</span>
      </label>

      <p class="rounded-lg bg-warning-soft px-3 py-2 text-xs text-ink-soft">{{ t('desk.compensate.commission_note') }}</p>
    </div>
    <template v-if="result" #footer>
      <AppButton variant="primary" data-test="compensate-close" @click="open = false">{{ t('common.done') }}</AppButton>
    </template>
    <template v-else #footer>
      <AppButton @click="open = false">{{ t('common.back') }}</AppButton>
      <AppButton variant="primary" :disabled="!canSave" :loading="saving" data-test="compensate-save" @click="save">
        {{ t('desk.compensate.save') }}
      </AppButton>
    </template>
  </AppDialog>
</template>
