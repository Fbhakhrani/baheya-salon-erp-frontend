<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import { errorMessage } from '@/app/http'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { formErrors } from '@/modules/purchasing/shared'
import { accountingApi, type AssetRequest, type AssetRequestStatus, type FixedAsset } from '../../api'
import { today, useBooks } from '../../shared'

/**
 * Employees' requests for assets. An available asset approved is handed over at once; a new one
 * is approved, bought, and fulfilled by handing over the asset when it arrives.
 */
const props = defineProps<{ assets: FixedAsset[] }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const toast = useToast()
const format = useFormat()
const session = useSession()
const { local } = useBooks()
const canManage = computed(() => session.can('accounting.manage'))

const status = ref<AssetRequestStatus | ''>('pending')
const requests = ref<AssetRequest[]>([])
const loading = ref(true)
const tones: Record<AssetRequestStatus, 'warning' | 'info' | 'success' | 'danger' | 'neutral'> = {
  pending: 'warning',
  approved: 'info',
  fulfilled: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
}
/** Free to hand over: in use, held by no one. */
const free = computed(() => props.assets.filter((a) => a.status === 'active' && !a.employee_id))

async function load(): Promise<void> {
  loading.value = true
  try {
    requests.value = await accountingApi.assetRequests(status.value || undefined)
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    loading.value = false
  }
}
onMounted(load)
watch(status, load)

// Deciding or fulfilling one.
const acting = ref<AssetRequest | null>(null)
const action = ref<'approved' | 'rejected' | 'fulfil'>('approved')
const open = ref(false)
const form = reactive({ note: '', date: today(), condition: '', fixed_asset_id: '' })
const errors = ref<Record<string, string>>({})
const saving = ref(false)

function start(request: AssetRequest, what: 'approved' | 'rejected' | 'fulfil'): void {
  acting.value = request
  action.value = what
  Object.assign(form, { note: '', date: today(), condition: '', fixed_asset_id: '' })
  errors.value = {}
  open.value = true
}

async function save(): Promise<void> {
  if (!acting.value) return
  saving.value = true
  errors.value = {}
  try {
    if (action.value === 'fulfil')
      await accountingApi.fulfilAssetRequest(acting.value.id, {
        fixed_asset_id: form.fixed_asset_id,
        date: form.date,
        condition: form.condition.trim() || null,
      })
    else
      await accountingApi.decideAssetRequest(acting.value.id, {
        status: action.value,
        note: form.note.trim() || null,
        date: form.date,
        condition: form.condition.trim() || null,
      })
    toast.success(t('assets.requests.saved'))
    open.value = false
    await load()
    emit('changed')
  } catch (error) {
    errors.value = formErrors(error, t('common.something_wrong'), toast.error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppCard :padded="false">
    <div class="flex flex-wrap items-center justify-between gap-3 px-5 pt-4">
      <p class="text-sm text-muted">{{ t('assets.requests.intro') }}</p>
      <AppSelect
        v-model="status"
        class="w-44"
        :options="[
          { value: '', label: t('assets.requests.all') },
          ...(['pending', 'approved', 'fulfilled', 'rejected', 'cancelled'] as const).map((s) => ({
            value: s,
            label: t(`assets.requests.status.${s}`),
          })),
        ]"
      />
    </div>
    <div v-if="loading" class="flex justify-center p-8"><AppSpinner /></div>
    <div v-else class="overflow-x-auto">
      <table class="w-full text-sm">
        <thead class="border-b border-line text-xs text-ink-soft">
          <tr>
            <th class="px-4 py-3 text-start font-medium">{{ t('assets.requests.request') }}</th>
            <th class="px-4 py-3 text-start font-medium">{{ t('assets.requests.employee') }}</th>
            <th class="px-4 py-3 text-start font-medium">{{ t('assets.requests.asked_for') }}</th>
            <th class="px-4 py-3 text-start font-medium">{{ t('assets.requests.reason') }}</th>
            <th class="px-4 py-3 text-start font-medium">{{ t('assets.requests.state') }}</th>
            <th class="w-56" />
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in requests" :key="r.id" class="border-b border-line align-top">
            <td class="px-4 py-2.5">
              <span class="font-mono text-xs text-muted">{{ r.code }}</span>
              <span class="block text-xs text-muted">{{ format.date(r.created_at) }}</span>
            </td>
            <td class="px-4 py-2.5">
              {{ r.employee ? local(r.employee.name_en, r.employee.name_ar) : '' }}
              <span v-if="r.employee?.branch" class="block text-xs text-muted">{{
                local(r.employee.branch.name_en, r.employee.branch.name_ar)
              }}</span>
            </td>
            <td class="px-4 py-2.5">
              <AppBadge :tone="r.kind === 'new' ? 'info' : 'neutral'">{{ t(`assets.requests.kind.${r.kind}`) }}</AppBadge>
              <span class="block">{{ r.asset ? `${r.asset.code} · ${local(r.asset.name_en, r.asset.name_ar)}` : r.description }}</span>
              <span v-if="r.category" class="block text-xs text-muted">{{ local(r.category.name_en, r.category.name_ar) }}</span>
            </td>
            <td class="px-4 py-2.5 whitespace-pre-line">{{ r.reason }}</td>
            <td class="px-4 py-2.5">
              <AppBadge :tone="tones[r.status]">{{ t(`assets.requests.status.${r.status}`) }}</AppBadge>
              <span v-if="r.decision_note" class="block text-xs text-muted">{{ r.decision_note }}</span>
            </td>
            <td class="px-4 py-2.5 text-end whitespace-nowrap">
              <template v-if="canManage && r.status === 'pending'">
                <AppButton size="sm" variant="primary" @click="start(r, 'approved')">{{ t('assets.requests.approve') }}</AppButton>
                <AppButton size="sm" class="ms-2" @click="start(r, 'rejected')">{{ t('assets.requests.reject') }}</AppButton>
              </template>
              <AppButton v-else-if="canManage && r.status === 'approved'" size="sm" variant="primary" @click="start(r, 'fulfil')">{{
                t('assets.requests.fulfil')
              }}</AppButton>
            </td>
          </tr>
          <tr v-if="!requests.length">
            <td colspan="6" class="px-4 py-10 text-center text-ink-soft">{{ t('assets.requests.empty') }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </AppCard>

  <AppDialog
    v-model:open="open"
    :title="
      acting
        ? `${acting.code} · ${t(action === 'fulfil' ? 'assets.requests.fulfil' : action === 'approved' ? 'assets.requests.approve' : 'assets.requests.reject')}`
        : ''
    "
  >
    <form v-if="acting" id="asset-request-form" class="grid gap-4" @submit.prevent="save">
      <p v-if="action === 'approved'" class="text-sm text-ink-soft">
        {{ acting.kind === 'existing' ? t('assets.requests.approve_existing') : t('assets.requests.approve_new') }}
      </p>
      <p v-if="action === 'fulfil'" class="text-sm text-ink-soft">{{ t('assets.requests.fulfil_hint') }}</p>
      <!-- A refusal about the request itself (its asset handed to someone else meanwhile, the employee gone). -->
      <p v-if="errors.status" class="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{{ errors.status }}</p>
      <AppSelect
        v-if="action === 'fulfil'"
        v-model="form.fixed_asset_id"
        :label="t('assets.asset')"
        :options="[
          { value: '', label: t('inventory.choose') },
          ...free.map((a) => ({
            value: a.id,
            label: `${a.code} · ${local(a.name_en, a.name_ar)}${a.serial_number ? ' · ' + a.serial_number : ''}`,
          })),
        ]"
        :error="errors.fixed_asset_id"
        required
      />
      <AppInput
        v-if="action === 'fulfil' || (action === 'approved' && acting.kind === 'existing')"
        v-model="form.date"
        type="date"
        :max="today()"
        :label="t('assets.requests.handed_on')"
        :error="errors.date"
        required
      />
      <AppInput
        v-if="action === 'fulfil' || (action === 'approved' && acting.kind === 'existing')"
        v-model="form.condition"
        :label="t('assets.move.condition')"
        :error="errors.condition"
      />
      <AppInput
        v-if="action !== 'fulfil'"
        v-model="form.note"
        :label="t('assets.requests.note')"
        :error="errors.note"
        :required="action === 'rejected'"
      />
    </form>
    <template #footer>
      <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
      <AppButton :variant="action === 'rejected' ? 'danger' : 'primary'" type="submit" form="asset-request-form" :loading="saving">{{
        t('common.save')
      }}</AppButton>
    </template>
  </AppDialog>
</template>
