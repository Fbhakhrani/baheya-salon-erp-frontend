<script setup lang="ts">
import { useDebounceFn } from '@vueuse/core'
import { reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import AppTextarea from '@/components/ui/AppTextarea.vue'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { formErrors } from '@/modules/purchasing/shared'
import { accountingApi } from '../../api'
import { useBooks } from '../../shared'

const open = defineModel<boolean>('open', { required: true })
/**
 * Reporting a problem on an asset. Given an asset (its page, or My HR for the one she holds), it
 * is about that asset; otherwise the asset is picked from those of the branches the user looks after.
 */
const props = defineProps<{ asset?: { id: string; code?: string; name_en: string; name_ar: string | null } | null }>()
const emit = defineEmits<{ reported: [id: string] }>()
const { t } = useI18n()
const toast = useToast()
const { local } = useBooks()
/** Photos and notes go on the job's page, which those who look after assets can open. */
const followsJobs = useSession().canAny(['assets.maintenance', 'assets.maintenance_approve'])

const form = reactive<{ fixed_asset_id: string; problem: string; urgency: 'normal' | 'urgent' }>({
  fixed_asset_id: '',
  problem: '',
  urgency: 'normal',
})
const errors = ref<Record<string, string>>({})
const saving = ref(false)
const search = ref('')
const found = ref<{ value: string; label: string }[]>([])

const find = useDebounceFn(async () => {
  const assets = await accountingApi.maintainableAssets(search.value.trim()).catch(() => [])
  found.value = assets.map((a) => ({
    value: a.id,
    label: [a.code, local(a.name_en, a.name_ar), a.serial_number, a.branch ? local(a.branch.name_en, a.branch.name_ar) : null]
      .filter(Boolean)
      .join(' · '),
  }))
}, 250)

watch(open, (shown) => {
  if (!shown) return
  Object.assign(form, { fixed_asset_id: props.asset?.id ?? '', problem: '', urgency: 'normal' })
  errors.value = {}
  search.value = ''
  if (!props.asset) void find()
})
watch(search, () => void find())

async function save(): Promise<void> {
  saving.value = true
  errors.value = {}
  try {
    const job = await accountingApi.reportProblem({
      fixed_asset_id: form.fixed_asset_id,
      problem: form.problem.trim(),
      urgency: form.urgency,
    })
    toast.success(t('maintenance.reported', { code: job.code }))
    open.value = false
    emit('reported', job.id)
  } catch (error) {
    errors.value = formErrors(error, t('common.something_wrong'), toast.error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppDialog v-model:open="open" :title="t('maintenance.report')">
    <form id="report-problem-form" class="grid gap-4" @submit.prevent="save">
      <p v-if="asset" class="text-sm">
        <span class="font-mono text-xs text-muted">{{ asset.code }}</span> {{ local(asset.name_en, asset.name_ar) }}
      </p>
      <template v-else>
        <AppInput v-model="search" :label="t('maintenance.find_asset')" :placeholder="t('assets.search')" />
        <AppSelect
          v-model="form.fixed_asset_id"
          :label="t('assets.asset')"
          :options="[{ value: '', label: t('inventory.choose') }, ...found]"
          :error="errors.fixed_asset_id"
          required
        />
      </template>
      <p v-if="asset && errors.fixed_asset_id" class="text-xs text-danger">{{ errors.fixed_asset_id }}</p>
      <AppTextarea
        v-model="form.problem"
        :label="t('maintenance.problem')"
        :hint="t('maintenance.problem_hint')"
        :error="errors.problem"
        required
      />
      <div class="flex gap-4 text-sm">
        <label v-for="u in ['normal', 'urgent'] as const" :key="u" class="flex items-center gap-2">
          <input v-model="form.urgency" type="radio" :value="u" class="accent-(--color-primary)" />
          {{ t(`maintenance.urgency.${u}`) }}
        </label>
      </div>
      <p v-if="followsJobs" class="text-xs text-muted">{{ t('maintenance.photo_hint') }}</p>
    </form>
    <template #footer>
      <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
      <AppButton variant="primary" type="submit" form="report-problem-form" :loading="saving">{{ t('maintenance.send') }}</AppButton>
    </template>
  </AppDialog>
</template>
