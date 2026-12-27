<script setup lang="ts">
import { unitName } from '@/modules/inventory/format'
import { ask } from '@/composables/useAsk'
import { PackageCheck, Plus, Trash2, Undo2 } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage } from '@/app/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import ProductPicker from './ProductPicker.vue'
import { issuesApi, type IssueServiceDetail, type MaterialIssue } from '../issuesApi'
import type { Product } from '@/types/api'

const dialogOpen = defineModel<boolean>('open', { required: true })
/**
 * Issuing materials for one sold service: the recipe as the suggestion, what was issued before
 * (to take back), or recording that the service used none (with the reason).
 */
const props = defineProps<{ invoiceLineId: string | null }>()
const emit = defineEmits<{ changed: [] }>()
const { t, locale } = useI18n()
const format = useFormat()
const toast = useToast()
const session = useSession()
const canIssue = computed(() => session.can('inventory.issue'))
const local = (en: string | null | undefined, ar: string | null | undefined) => (locale.value === 'ar' && ar) || en || ''
const time = (value: string) =>
  new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Riyadh' }).format(new Date(value))
const qty = (value: string | number | null) => (value === null ? '—' : Number(value).toLocaleString('en', { maximumFractionDigits: 3 }))
const noneOpen = ref(false)
const noneReason = ref('')

// ---- Issuing --------------------------------------------------------------------------------
type Row = {
  product_id: string
  code: string
  name_en: string
  name_ar: string | null
  unit: string
  quantity: string
  on_hand: string | null
  standard: string | null
}
const detail = ref<IssueServiceDetail | null>(null)
const rows = ref<Row[]>([])
const notes = ref('')
const saving = ref(false)
const errors = ref<string>('')

async function load(lineId: string): Promise<void> {
  detail.value = null
  rows.value = []
  notes.value = ''
  errors.value = ''
  try {
    detail.value = await issuesApi.service(lineId)
    // The recipe is the suggestion; the store keeper changes what is actually handed over.
    if (!detail.value.issues.some((i) => i.status === 'issued')) {
      rows.value = detail.value.suggested.map((s) => ({ ...s, quantity: String(Number(s.quantity)), standard: s.quantity }))
    }
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
    dialogOpen.value = false
  }
}

function addProduct(product: Product): void {
  if (rows.value.some((r) => r.product_id === product.id)) return
  rows.value.push({
    product_id: product.id,
    code: product.code,
    name_en: product.name_en,
    name_ar: product.name_ar ?? null,
    unit: product.unit,
    quantity: '',
    on_hand: null,
    standard: null,
  })
}

const issueTotal = computed(() => rows.value.filter((r) => Number(r.quantity) > 0).length)

async function issue(): Promise<void> {
  if (!detail.value) return
  const lines = rows.value.filter((r) => Number(r.quantity) > 0).map((r) => ({ product_id: r.product_id, quantity: Number(r.quantity) }))
  if (!lines.length) {
    errors.value = t('issues.nothing_to_issue')
    return
  }
  saving.value = true
  errors.value = ''
  try {
    const done = await issuesApi.issue({ invoice_line_id: detail.value.invoice_line_id, notes: notes.value || undefined, lines })
    toast.success(t('issues.issued_toast', { code: done.code }))
    dialogOpen.value = false
    emit('changed')
  } catch (error) {
    errors.value = errorMessage(error, t('common.something_wrong'))
  } finally {
    saving.value = false
  }
}

async function cancelIssue(item: MaterialIssue): Promise<void> {
  if (!detail.value || !(await ask.confirm(t('issues.cancel_confirm', { code: item.code })))) return
  try {
    await issuesApi.cancel(item.id)
    toast.success(t('issues.cancelled_toast'))
    detail.value = await issuesApi.service(detail.value.invoice_line_id)
    emit('changed')
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  }
}

watch(
  () => [dialogOpen.value, props.invoiceLineId] as const,
  ([isOpen, id]) => {
    if (isOpen && id) {
      noneOpen.value = false
      noneReason.value = ''
      void load(id)
    }
  },
  { immediate: true },
)

async function noneUsed(): Promise<void> {
  if (!detail.value || !noneReason.value.trim()) return
  saving.value = true
  try {
    await issuesApi.none(detail.value.invoice_line_id, noneReason.value.trim())
    toast.success(t('issues.none_saved'))
    dialogOpen.value = false
    emit('changed')
  } catch (error) {
    errors.value = errorMessage(error, t('common.something_wrong'))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <!-- Issuing for one service -->
  <AppDialog v-model:open="dialogOpen" :title="detail ? local(detail.name_en, detail.name_ar) : t('issues.issue')" size="lg">
    <div v-if="!detail" class="grid place-items-center py-10"><AppSpinner class="text-muted" /></div>
    <div v-else class="grid gap-5 text-sm">
      <dl class="grid grid-cols-2 gap-x-6 gap-y-1 sm:grid-cols-4">
        <div>
          <dt class="text-xs text-muted">{{ t('issues.invoice') }}</dt>
          <dd class="font-mono text-xs">{{ detail.invoice.code }}</dd>
        </div>
        <div>
          <dt class="text-xs text-muted">{{ t('issues.staff') }}</dt>
          <dd>{{ detail.staff ? local(detail.staff.name_en, detail.staff.name_ar) : '—' }}</dd>
        </div>
        <div>
          <dt class="text-xs text-muted">{{ t('issues.client') }}</dt>
          <dd>{{ detail.client || '—' }}</dd>
        </div>
        <div>
          <dt class="text-xs text-muted">{{ t('issues.warehouse') }}</dt>
          <dd>{{ detail.warehouse ? local(detail.warehouse.name_en, detail.warehouse.name_ar) : '—' }}</dd>
        </div>
      </dl>

      <!-- Issued before -->
      <div
        v-for="item in detail.issues"
        :key="item.id"
        class="rounded-lg border border-line"
        :class="item.status === 'cancelled' ? 'opacity-60' : ''"
      >
        <div class="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
          <span class="font-mono text-xs">{{ item.code }}</span>
          <span class="text-xs text-muted">{{ format.date(item.issued_at) }} {{ time(item.issued_at) }} · {{ item.issued_by }}</span>
          <span v-if="item.status === 'cancelled'" class="rounded bg-surface-muted px-1.5 text-xs">{{ t('issues.cancelled') }}</span>
          <span v-if="item.no_materials" class="rounded bg-info-soft px-1.5 text-xs text-info">{{ t('issues.none_used_badge') }}</span>
          <span class="ms-auto font-medium tabular-nums">{{ format.money(item.value) }}</span>
          <AppButton v-if="item.status === 'issued' && canIssue" size="sm" variant="ghost" :icon="Undo2" @click="cancelIssue(item)">{{
            t('issues.cancel')
          }}</AppButton>
        </div>
        <p v-if="item.notes" class="border-b border-line px-3 py-1.5 text-xs text-muted">{{ item.notes }}</p>
        <ul class="divide-y divide-line">
          <li v-for="l in item.lines" :key="l.product_id" class="flex items-center gap-3 px-3 py-1.5">
            <span class="flex-1">{{ local(l.name_en, l.name_ar) }}</span>
            <span class="tabular-nums">{{ qty(l.quantity) }} {{ unitName(l.unit, t) }}</span>
            <span v-if="l.standard_quantity !== null" class="w-32 text-end text-xs text-muted tabular-nums"
              >{{ t('issues.recipe') }}: {{ qty(l.standard_quantity) }}</span
            >
            <span v-else class="w-32 text-end text-xs text-muted">{{ t('issues.not_in_recipe') }}</span>
          </li>
        </ul>
      </div>

      <!-- What to issue now -->
      <div>
        <h3 class="mb-2 font-semibold">
          {{ detail.issues.some((i) => i.status === 'issued') ? t('issues.issue_more') : t('issues.to_issue') }}
        </h3>
        <p v-if="!detail.suggested.length && !rows.length" class="mb-2 text-xs text-muted">{{ t('issues.no_recipe_hint') }}</p>
        <table v-if="rows.length" class="mb-3 w-full">
          <thead class="text-xs text-muted">
            <tr>
              <th class="py-1 text-start font-medium">{{ t('issues.product') }}</th>
              <th class="py-1 text-end font-medium">{{ t('issues.recipe') }}</th>
              <th class="py-1 text-end font-medium">{{ t('issues.on_hand') }}</th>
              <th class="w-36 py-1 text-end font-medium">{{ t('issues.quantity') }}</th>
              <th class="w-8" />
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr v-for="(r, i) in rows" :key="r.product_id">
              <td class="py-1.5">
                {{ local(r.name_en, r.name_ar) }} <span class="font-mono text-xs text-subtle">{{ r.code }}</span>
              </td>
              <td class="py-1.5 text-end text-muted tabular-nums">{{ r.standard !== null ? `${qty(r.standard)} ${r.unit}` : '—' }}</td>
              <td
                class="py-1.5 text-end tabular-nums"
                :class="r.on_hand !== null && Number(r.on_hand) < Number(r.quantity || 0) ? 'text-danger' : 'text-muted'"
              >
                {{ r.on_hand !== null ? `${qty(r.on_hand)} ${r.unit}` : '—' }}
              </td>
              <td class="py-1.5 text-end">
                <div class="inline-flex items-center gap-1">
                  <input
                    v-model="r.quantity"
                    type="number"
                    min="0"
                    step="any"
                    dir="ltr"
                    class="h-9 w-24 rounded-lg border border-line px-2 text-end"
                    :aria-label="t('issues.quantity')"
                  />
                  <span class="w-8 text-start text-xs text-muted">{{ unitName(r.unit, t) }}</span>
                </div>
              </td>
              <td class="py-1.5 text-end">
                <button
                  type="button"
                  class="grid size-8 place-items-center rounded-lg text-muted hover:bg-surface-muted"
                  :aria-label="t('issues.remove')"
                  @click="rows.splice(i, 1)"
                >
                  <Trash2 class="size-4" />
                </button>
              </td>
            </tr>
          </tbody>
        </table>
        <div class="flex items-center gap-2">
          <Plus class="size-4 text-muted" />
          <div class="flex-1">
            <ProductPicker
              :filters="['active', 'used_in_services']"
              :exclude="rows.map((r) => r.product_id)"
              :placeholder="t('issues.add_product')"
              @pick="addProduct"
            />
          </div>
        </div>
        <textarea
          v-model="notes"
          rows="2"
          maxlength="500"
          class="mt-3 w-full rounded-lg border border-line px-3 py-2"
          :placeholder="t('issues.notes')"
        />
        <p v-if="errors" class="mt-2 text-sm text-danger" role="alert">{{ errors }}</p>
      </div>

      <!-- The service used none of its materials -->
      <div v-if="canIssue && !detail.issues.some((i) => i.status === 'issued')" class="rounded-lg border border-dashed border-line p-3">
        <button v-if="!noneOpen" type="button" class="text-sm text-primary hover:underline" @click="noneOpen = true">
          {{ t('issues.none_used') }}
        </button>
        <div v-else class="flex flex-col gap-2">
          <label class="text-xs font-medium text-ink-soft" for="none-reason">{{ t('issues.none_reason') }}</label>
          <input
            id="none-reason"
            v-model="noneReason"
            maxlength="500"
            class="h-9 rounded-lg border border-line px-3"
            :placeholder="t('issues.none_reason_hint')"
          />
          <div class="flex gap-2">
            <AppButton size="sm" variant="primary" :loading="saving" :disabled="!noneReason.trim()" @click="noneUsed">{{
              t('issues.none_save')
            }}</AppButton>
            <AppButton size="sm" variant="ghost" @click="noneOpen = false">{{ t('common.cancel') }}</AppButton>
          </div>
        </div>
      </div>
    </div>
    <template #footer>
      <AppButton @click="dialogOpen = false">{{ t('common.close') }}</AppButton>
      <AppButton v-if="detail && canIssue" variant="primary" :icon="PackageCheck" :loading="saving" :disabled="!issueTotal" @click="issue">
        {{ t('issues.issue_now', { count: issueTotal }, issueTotal) }}
      </AppButton>
    </template>
  </AppDialog>
</template>
