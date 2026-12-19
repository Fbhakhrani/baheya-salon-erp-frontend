<script setup lang="ts">
import { halalas, sar, text, times } from '@/app/money'
import { CircleCheck, CircleX, PackageX } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage, validationErrors } from '@/app/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { custodyApi, type CustodyItem, type LossHandling } from '../custodyApi'

/**
 * Settles custody: back in good condition (into stock), or damaged / lost, which is written off
 * or charged to her salary, as the business's setting says.
 */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ item: CustodyItem | null; lossHandling: LossHandling }>()
const emit = defineEmits<{ settled: [] }>()
const { t, locale } = useI18n()
const format = useFormat()
const toast = useToast()

const quantity = ref('1')
const condition = ref<'good' | 'damaged' | 'lost'>('good')
const handling = ref<'write_off' | 'charge' | null>(null)
const amount = ref('')
const months = ref(1)
const notes = ref('')
const saving = ref(false)
const errors = ref<Record<string, string>>({})

watch(open, (isOpen) => {
  if (!isOpen || !props.item) return
  quantity.value = String(Number(props.item.held))
  condition.value = 'good'
  handling.value = props.lossHandling === 'write_off' ? 'write_off' : props.lossHandling === 'deduct' ? 'charge' : null
  months.value = 1
  notes.value = ''
  errors.value = {}
  syncAmount()
})

const local = (en: string, ar: string | null) => (locale.value === 'ar' && ar) || en
/** What the quantity costs, in halalas. */
const cost = computed(() => (props.item ? times(halalas(props.item.unit_cost), quantity.value || 0) : 0))
function syncAmount(): void {
  amount.value = text(cost.value)
}
watch(quantity, syncAmount)

const loss = computed(() => condition.value !== 'good')
const charging = computed(() => loss.value && handling.value === 'charge')
const perMonth = computed(() => (months.value > 0 ? Number(amount.value || 0) / months.value : 0))
const ready = computed(
  () =>
    !!props.item &&
    Number(quantity.value) > 0 &&
    Number(quantity.value) <= Number(props.item.held) &&
    (!loss.value || (!!handling.value && !!notes.value.trim())) &&
    (!charging.value || Number(amount.value) > 0),
)

async function save(): Promise<void> {
  if (!props.item) return
  saving.value = true
  errors.value = {}
  try {
    const done = await custodyApi.settle(props.item.id, {
      quantity: Number(quantity.value),
      condition: condition.value,
      handling: loss.value ? handling.value : null,
      charge_amount: charging.value ? Number(amount.value) : null,
      months: charging.value ? months.value : null,
      notes: notes.value.trim() || null,
    })
    toast.success(t(`custody.settled_toast.${done.outcome}`, { code: done.code }))
    open.value = false
    emit('settled')
  } catch (e) {
    const invalid = validationErrors(e)
    errors.value = invalid
      ? Object.fromEntries(Object.entries(invalid.errors).map(([k, v]) => [k, v[0] ?? '']))
      : { _: errorMessage(e, t('common.something_wrong')) }
  } finally {
    saving.value = false
  }
}

const conditions = [
  { key: 'good', icon: CircleCheck, tone: 'text-success' },
  { key: 'damaged', icon: PackageX, tone: 'text-warning' },
  { key: 'lost', icon: CircleX, tone: 'text-danger' },
] as const
</script>

<template>
  <AppDialog v-model:open="open" :title="t('custody.settle_title')" size="md">
    <div v-if="item" class="grid gap-4 text-sm">
      <div class="rounded-lg bg-surface-muted px-3 py-2">
        <p class="font-medium">{{ local(item.product.name_en, item.product.name_ar) }}</p>
        <p class="text-xs text-muted">
          {{ local(item.employee.name_en, item.employee.name_ar) }} · {{ item.issue_code }} · {{ format.date(item.issued_at) }} ·
          {{ t('custody.holds', { quantity: Number(item.held), unit: item.product.unit }) }}
        </p>
      </div>

      <label class="grid gap-1">
        <span class="text-xs font-medium text-ink-soft">{{ t('issues.quantity') }} *</span>
        <input
          v-model="quantity"
          type="number"
          min="0"
          :max="Number(item.held)"
          step="any"
          dir="ltr"
          class="h-10 w-32 rounded-lg border border-line px-3"
          :aria-invalid="!!errors.quantity"
        />
        <span v-if="errors.quantity" class="text-xs text-danger">{{ errors.quantity }}</span>
      </label>

      <fieldset>
        <legend class="mb-1.5 text-xs font-medium text-ink-soft">{{ t('custody.condition') }} *</legend>
        <div class="grid grid-cols-3 gap-2">
          <label
            v-for="c in conditions"
            :key="c.key"
            class="flex cursor-pointer flex-col items-center gap-1 rounded-lg border p-3 text-center"
            :class="condition === c.key ? 'border-primary bg-primary/5' : 'border-line hover:bg-surface-muted'"
          >
            <input v-model="condition" type="radio" name="condition" :value="c.key" class="sr-only" />
            <component :is="c.icon" class="size-5" :class="c.tone" />
            <span class="text-xs font-medium">{{ t(`custody.conditions.${c.key}`) }}</span>
          </label>
        </div>
        <p class="mt-1.5 text-xs text-muted">{{ t(`custody.condition_hints.${condition}`) }}</p>
      </fieldset>

      <template v-if="loss">
        <fieldset v-if="lossHandling === 'choose'">
          <legend class="mb-1.5 text-xs font-medium text-ink-soft">{{ t('custody.handling') }} *</legend>
          <div class="grid gap-2 sm:grid-cols-2">
            <label
              v-for="h in ['write_off', 'charge'] as const"
              :key="h"
              class="flex cursor-pointer gap-2 rounded-lg border p-3"
              :class="handling === h ? 'border-primary bg-primary/5' : 'border-line hover:bg-surface-muted'"
            >
              <input v-model="handling" type="radio" name="handling" :value="h" class="mt-0.5 accent-(--color-primary)" />
              <span>
                <span class="block font-medium">{{ t(`custody.handlings.${h}`) }}</span>
                <span class="block text-xs text-muted">{{ t(`custody.handlings.${h}_hint`) }}</span>
              </span>
            </label>
          </div>
          <span v-if="errors.handling" class="text-xs text-danger">{{ errors.handling }}</span>
        </fieldset>
        <p v-else class="rounded-lg bg-surface-muted px-3 py-2 text-xs text-muted">{{ t(`custody.policy.${lossHandling}`) }}</p>

        <div v-if="charging" class="grid gap-3 rounded-lg border border-line p-3 sm:grid-cols-2">
          <label class="grid gap-1">
            <span class="text-xs font-medium text-ink-soft">{{ t('custody.charge_amount') }} *</span>
            <input v-model="amount" type="number" min="0" step="0.01" dir="ltr" class="h-10 rounded-lg border border-line px-3" />
            <span class="text-xs text-muted">{{ t('custody.cost_was', { cost: format.money(sar(cost)) }) }}</span>
          </label>
          <label class="grid gap-1">
            <span class="text-xs font-medium text-ink-soft">{{ t('custody.months') }}</span>
            <select v-model.number="months" class="h-10 rounded-lg border border-line bg-surface px-3">
              <option v-for="m in 12" :key="m" :value="m">{{ t('custody.months_n', { n: m }, m) }}</option>
            </select>
            <span class="text-xs text-muted">{{ t('custody.per_month', { amount: format.money(perMonth) }) }}</span>
          </label>
          <p class="text-xs text-muted sm:col-span-2">{{ t('custody.charge_hint') }}</p>
        </div>

        <label class="grid gap-1">
          <span class="text-xs font-medium text-ink-soft">{{ t('custody.what_happened') }} *</span>
          <textarea
            v-model="notes"
            rows="2"
            maxlength="500"
            class="rounded-lg border border-line px-3 py-2"
            :placeholder="t('custody.what_happened_hint')"
          />
        </label>
      </template>
      <p v-if="errors._" class="text-danger" role="alert">{{ errors._ }}</p>
    </div>
    <template #footer>
      <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
      <AppButton variant="primary" :loading="saving" :disabled="!ready" @click="save">{{
        charging ? t('custody.ask_approval') : t('custody.settle')
      }}</AppButton>
    </template>
  </AppDialog>
</template>
