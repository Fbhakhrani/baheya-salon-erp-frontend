<script setup lang="ts" generic="P extends { date: string; lines: unknown[] }">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppInput from '@/components/ui/AppInput.vue'
import { http, errorMessage } from '@/app/http'
import { ask } from '@/composables/useAsk'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { formErrors } from '@/modules/purchasing/shared'
import { useBooks } from '../shared'

/**
 * A month-end entry that follows a rule (provisions, depreciation): pick an ended month, see what
 * it would book, book it; and the entries made, by hand or by the job on the 1st of each month.
 * The page gives the endpoint, the texts and how a preview's lines are shown.
 */
const props = defineProps<{
  /** e.g. /accounting/provision-runs */
  endpoint: string
  /** Where its texts are: title, intro, nothing, booked, cancel_confirm ({date}) and book ({date}). */
  texts: string
  /** The run's total field: change or amount. */
  totalField: 'change' | 'amount'
}>()
const emit = defineEmits<{ booked: [] }>()

type Run = { id: string; code: string; date: string; status: string; automatic: boolean; by: string | null } & Record<string, unknown>

const { t } = useI18n()
const toast = useToast()
const format = useFormat()
const session = useSession()
const { amount } = useBooks()
const canBook = computed(() => session.can('accounting.close'))

/** Last month, as Y-m: the latest month that has ended. */
function lastMonth(): string {
  const d = new Date()
  d.setDate(1)
  d.setMonth(d.getMonth() - 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

const month = ref(lastMonth())
const preview = ref<P | null>(null)
const runs = ref<Run[]>([])
const errors = ref<Record<string, string>>({})
const looking = ref(false)
const posting = ref(false)

async function loadRuns(): Promise<void> {
  runs.value = (await http.get<{ data: Run[] }>(props.endpoint).catch(() => null))?.data.data ?? []
}

async function look(): Promise<void> {
  errors.value = {}
  looking.value = true
  try {
    preview.value = (await http.post<P>(`${props.endpoint}/preview`, { month: month.value })).data
  } catch (error) {
    preview.value = null
    errors.value = formErrors(error, t('common.something_wrong'), toast.error)
  } finally {
    looking.value = false
  }
}

async function post(): Promise<void> {
  posting.value = true
  try {
    await http.post(props.endpoint, { month: month.value })
    toast.success(t(`${props.texts}.booked`))
    preview.value = null
    await loadRuns()
    emit('booked')
  } catch (error) {
    errors.value = formErrors(error, t('common.something_wrong'), toast.error)
  } finally {
    posting.value = false
  }
}

async function cancel(run: Run): Promise<void> {
  if (!(await ask.confirm(t(`${props.texts}.cancel_confirm`, { date: format.date(run.date) })))) return
  await http.post(`${props.endpoint}/${run.id}/cancel`).catch((e) => toast.error(errorMessage(e, t('common.something_wrong'))))
  await loadRuns()
  emit('booked')
}

onMounted(loadRuns)
</script>

<template>
  <AppCard :title="t(`${texts}.title`)">
    <p class="text-sm text-muted">{{ t(`${texts}.intro`) }}</p>
    <div v-if="canBook" class="mt-4 flex flex-wrap items-end gap-3">
      <AppInput v-model="month" type="month" :max="lastMonth()" :label="t('month_end.month')" :error="errors.month" />
      <AppButton :loading="looking" @click="look">{{ t('month_end.preview') }}</AppButton>
    </div>

    <div v-if="preview" class="mt-4 overflow-x-auto">
      <p v-if="!preview.lines.length" class="text-sm text-muted">{{ t(`${texts}.nothing`) }}</p>
      <template v-else>
        <slot name="preview" :preview="preview" />
        <AppButton class="mt-3" variant="primary" :loading="posting" @click="post">
          {{ t(`${texts}.book`, { date: format.date(preview.date) }) }}
        </AppButton>
      </template>
    </div>

    <table v-if="runs.length" class="mt-6 w-full text-sm">
      <thead>
        <tr class="border-b border-line text-xs text-muted">
          <th class="px-3 py-2 text-start font-semibold">{{ t('month_end.entry') }}</th>
          <th class="px-3 py-2 text-start font-semibold">{{ t('month_end.month_end') }}</th>
          <th class="px-3 py-2 text-start font-semibold">{{ t('month_end.by') }}</th>
          <th class="px-3 py-2 text-end font-semibold">{{ t('month_end.booked_amount') }}</th>
          <th class="w-24" />
        </tr>
      </thead>
      <tbody>
        <tr v-for="r in runs" :key="r.id" class="border-b border-line" :class="r.status !== 'posted' ? 'text-muted line-through' : ''">
          <td class="px-3 py-2 font-mono">{{ r.code }}</td>
          <td class="px-3 py-2">{{ format.date(r.date) }}</td>
          <td class="px-3 py-2">
            <AppBadge v-if="r.automatic" tone="neutral">{{ t('month_end.automatic') }}</AppBadge>
            <span v-else>{{ r.by ?? '—' }}</span>
          </td>
          <td class="px-3 py-2 text-end tabular-nums">{{ amount(String(r[totalField] ?? '0')) }}</td>
          <td class="px-3 py-2 text-end">
            <AppButton v-if="canBook && r.status === 'posted'" size="sm" variant="ghost" @click="cancel(r)">{{
              t('common.cancel')
            }}</AppButton>
          </td>
        </tr>
      </tbody>
    </table>
  </AppCard>
</template>
