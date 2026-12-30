<script setup lang="ts">
import { Plus, Wrench } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import AppTextarea from '@/components/ui/AppTextarea.vue'
import { errorMessage } from '@/app/http'
import { ask } from '@/composables/useAsk'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { formErrors } from '@/modules/purchasing/shared'
import { accountingApi, type AssetRequest, type MyAssets } from '../../api'
import { useBooks } from '../../shared'
import { maintenanceTone } from '../maintenance/maintenance'
import ReportProblemDialog from '../maintenance/ReportProblemDialog.vue'

/**
 * Self-service: the company assets I hold, and asking for one: an available asset, or a new
 * one that is not there yet.
 */
const { t } = useI18n()
const toast = useToast()
const format = useFormat()
const { local } = useBooks()

const mine = ref<MyAssets | null>(null)
const tones: Record<AssetRequest['status'], 'warning' | 'info' | 'success' | 'danger' | 'neutral'> = {
  pending: 'warning',
  approved: 'info',
  fulfilled: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
}

async function load(): Promise<void> {
  try {
    mine.value = await accountingApi.myAssets()
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  }
}
onMounted(load)

const open = ref(false)
const form = reactive<{ kind: 'existing' | 'new'; fixed_asset_id: string; category_id: string; description: string; reason: string }>({
  kind: 'existing',
  fixed_asset_id: '',
  category_id: '',
  description: '',
  reason: '',
})
const errors = ref<Record<string, string>>({})
const saving = ref(false)
const available = computed(() => mine.value?.available ?? [])

function start(): void {
  Object.assign(form, {
    kind: available.value.length ? 'existing' : 'new',
    fixed_asset_id: '',
    category_id: '',
    description: '',
    reason: '',
  })
  errors.value = {}
  open.value = true
}

async function send(): Promise<void> {
  saving.value = true
  errors.value = {}
  try {
    await accountingApi.requestAsset({
      kind: form.kind,
      fixed_asset_id: form.kind === 'existing' ? form.fixed_asset_id || null : null,
      category_id: form.kind === 'new' ? form.category_id || null : null,
      description: form.kind === 'new' ? form.description.trim() || null : null,
      reason: form.reason.trim(),
    })
    toast.success(t('assets.mine.sent'))
    open.value = false
    await load()
  } catch (error) {
    errors.value = formErrors(error, t('common.something_wrong'), toast.error)
  } finally {
    saving.value = false
  }
}

const reporting = ref(false)
const reportOn = ref<MyAssets['held'][number] | null>(null)
function report(asset: MyAssets['held'][number]): void {
  reportOn.value = asset
  reporting.value = true
}

async function cancel(request: AssetRequest): Promise<void> {
  if (!(await ask.confirm(t('assets.mine.cancel_confirm', { code: request.code })))) return
  try {
    await accountingApi.cancelAssetRequest(request.id)
    await load()
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  }
}
</script>

<template>
  <div v-if="!mine" class="flex justify-center p-8"><AppSpinner /></div>
  <div v-else class="grid gap-5 lg:grid-cols-2">
    <AppCard :title="t('assets.mine.held')" :padded="false">
      <ul class="divide-y divide-line text-sm">
        <li v-for="a in mine.held" :key="a.id" class="flex items-start justify-between gap-3 px-5 py-3">
          <div class="min-w-0">
            <span class="font-mono text-xs text-muted">{{ a.code }}</span>
            <span class="block font-medium">{{ local(a.name_en, a.name_ar) }}</span>
            <span class="block text-xs text-muted">
              {{ a.category ? local(a.category.name_en, a.category.name_ar) : ''
              }}<template v-if="a.serial_number">
                · <span dir="ltr">{{ a.serial_number }}</span></template
              >
            </span>
            <p v-if="!a.maintenance && a.rejected" class="mt-1 text-xs text-danger">
              {{ t('maintenance.rejected_report', { code: a.rejected.code })
              }}<template v-if="a.rejected.decision_note">: {{ a.rejected.decision_note }}</template>
            </p>
          </div>
          <AppBadge v-if="a.maintenance" :tone="maintenanceTone[a.maintenance.status]" class="shrink-0">{{
            t(`maintenance.status.${a.maintenance.status}`)
          }}</AppBadge>
          <AppButton v-else size="sm" variant="ghost" :icon="Wrench" class="shrink-0" @click="report(a)">{{
            t('maintenance.report')
          }}</AppButton>
        </li>
        <li v-if="!mine.held.length" class="px-5 py-8 text-center text-ink-soft">{{ t('assets.mine.none_held') }}</li>
      </ul>
      <p class="px-5 py-3 text-xs text-muted">{{ t('assets.mine.return_note') }}</p>
    </AppCard>

    <AppCard :title="t('assets.mine.requests')" :padded="false">
      <template #actions>
        <AppButton size="sm" variant="primary" :icon="Plus" @click="start">{{ t('assets.mine.ask') }}</AppButton>
      </template>
      <ul class="divide-y divide-line text-sm">
        <li v-for="r in mine.requests" :key="r.id" class="flex items-start justify-between gap-3 px-5 py-3">
          <div class="min-w-0">
            <span class="text-xs text-muted"
              ><bdi dir="ltr" class="font-mono">{{ r.code }}</bdi> · <bdi>{{ format.date(r.created_at) }}</bdi></span
            >
            <span class="block font-medium">{{ r.asset ? local(r.asset.name_en, r.asset.name_ar) : r.description }}</span>
            <span class="block text-xs text-muted">{{ r.reason }}</span>
            <span v-if="r.decision_note" class="block text-xs text-muted">{{ r.decision_note }}</span>
          </div>
          <div class="flex shrink-0 flex-col items-end gap-1">
            <AppBadge :tone="tones[r.status]">{{ t(`assets.requests.status.${r.status}`) }}</AppBadge>
            <button v-if="r.status === 'pending'" type="button" class="text-xs text-danger hover:underline" @click="cancel(r)">
              {{ t('assets.mine.cancel') }}
            </button>
          </div>
        </li>
        <li v-if="!mine.requests.length" class="px-5 py-8 text-center text-ink-soft">{{ t('assets.mine.no_requests') }}</li>
      </ul>
    </AppCard>
  </div>

  <ReportProblemDialog v-model:open="reporting" :asset="reportOn" @reported="load" />

  <AppDialog v-model:open="open" :title="t('assets.mine.ask')">
    <form id="asset-ask-form" class="grid gap-4" @submit.prevent="send">
      <div class="flex gap-4 text-sm">
        <label class="flex items-center gap-2">
          <input v-model="form.kind" type="radio" value="existing" :disabled="!available.length" />
          {{ t('assets.mine.kind_existing') }}
        </label>
        <label class="flex items-center gap-2">
          <input v-model="form.kind" type="radio" value="new" />
          {{ t('assets.mine.kind_new') }}
        </label>
      </div>
      <AppSelect
        v-if="form.kind === 'existing'"
        v-model="form.fixed_asset_id"
        :label="t('assets.asset')"
        :options="[
          { value: '', label: t('inventory.choose') },
          ...available.map((a) => ({
            value: a.id,
            label: `${local(a.name_en, a.name_ar)} · ${a.code}${a.category ? ' · ' + local(a.category.name_en, a.category.name_ar) : ''}`,
          })),
        ]"
        :error="errors.fixed_asset_id"
        required
      />
      <template v-else>
        <AppSelect
          v-model="form.category_id"
          :label="t('assets.category')"
          :options="[
            { value: '', label: t('assets.pick_category') },
            ...(mine?.categories ?? []).map((c) => ({ value: c.id, label: local(c.name_en, c.name_ar) })),
          ]"
          :error="errors.category_id"
          required
        />
        <AppInput
          v-model="form.description"
          :label="t('assets.mine.what')"
          :hint="t('assets.mine.what_hint')"
          :error="errors.description"
          required
        />
      </template>
      <AppTextarea v-model="form.reason" :label="t('assets.requests.reason')" :error="errors.reason" required />
    </form>
    <template #footer>
      <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
      <AppButton variant="primary" type="submit" form="asset-ask-form" :loading="saving">{{ t('assets.mine.send') }}</AppButton>
    </template>
  </AppDialog>
</template>
