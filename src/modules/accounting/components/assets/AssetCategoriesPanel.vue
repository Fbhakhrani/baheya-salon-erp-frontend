<script setup lang="ts">
import { Pencil, Plus } from 'lucide-vue-next'
import { computed, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { formErrors } from '@/modules/purchasing/shared'
import { accountingApi, type AccountRef, type AssetCategory } from '../../api'
import { useBooks } from '../../shared'

/** The kinds of assets: their account and useful life. Retired, not deleted, once used. */
const props = defineProps<{ categories: AssetCategory[]; accounts: AccountRef[] }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const toast = useToast()
const session = useSession()
const { local } = useBooks()
const canManage = computed(() => session.can('accounting.manage'))
const accountOf = (id: string) => props.accounts.find((a) => a.id === id)

const editing = ref<AssetCategory | null>(null)
const open = ref(false)
const form = reactive({ code: '', name_en: '', name_ar: '', account_id: '', useful_life_months: '60', is_active: true })
const errors = ref<Record<string, string>>({})
const saving = ref(false)

function start(category: AssetCategory | null): void {
  editing.value = category
  Object.assign(
    form,
    category
      ? { ...category, name_ar: category.name_ar ?? '', useful_life_months: String(category.useful_life_months) }
      : { code: '', name_en: '', name_ar: '', account_id: props.accounts[0]?.id ?? '', useful_life_months: '60', is_active: true },
  )
  errors.value = {}
  open.value = true
}

async function save(): Promise<void> {
  saving.value = true
  errors.value = {}
  try {
    await accountingApi.saveAssetCategory(
      {
        code: form.code.trim(),
        name_en: form.name_en.trim(),
        name_ar: form.name_ar.trim() || null,
        account_id: form.account_id,
        useful_life_months: Number(form.useful_life_months),
        is_active: form.is_active,
      },
      editing.value?.id,
    )
    toast.success(t('assets.categories.saved'))
    open.value = false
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
    <div class="flex items-center justify-between gap-3 px-5 pt-4">
      <p class="text-sm text-muted">{{ t('assets.categories.intro') }}</p>
      <AppButton v-if="canManage" size="sm" :icon="Plus" @click="start(null)">{{ t('assets.categories.add') }}</AppButton>
    </div>
    <table class="mt-3 w-full text-sm">
      <thead class="border-b border-line text-xs text-ink-soft">
        <tr>
          <th class="px-4 py-3 text-start font-medium">{{ t('assets.category') }}</th>
          <th class="px-4 py-3 text-start font-medium">{{ t('assets.account') }}</th>
          <th class="px-4 py-3 text-start font-medium">{{ t('assets.life') }}</th>
          <th class="w-16" />
        </tr>
      </thead>
      <tbody>
        <tr v-for="c in categories" :key="c.id" class="border-b border-line" :class="c.is_active ? '' : 'text-muted'">
          <td class="px-4 py-2.5">
            <span class="font-mono text-xs text-muted">{{ c.code }}</span>
            <span class="block font-medium">{{ local(c.name_en, c.name_ar) }}</span>
            <AppBadge v-if="!c.is_active" tone="neutral">{{ t('assets.categories.retired') }}</AppBadge>
          </td>
          <td class="px-4 py-2.5">
            {{
              accountOf(c.account_id)
                ? `${accountOf(c.account_id)!.code} · ${local(accountOf(c.account_id)!.name_en, accountOf(c.account_id)!.name_ar)}`
                : ''
            }}
          </td>
          <td class="px-4 py-2.5">
            {{
              c.useful_life_months % 12 === 0
                ? t('assets.years', { n: c.useful_life_months / 12 })
                : t('assets.months', { n: c.useful_life_months })
            }}
          </td>
          <td class="px-2 py-2.5 text-end">
            <button
              v-if="canManage"
              type="button"
              class="rounded p-1.5 text-muted hover:bg-surface-muted hover:text-ink"
              :title="t('common.edit')"
              @click="start(c)"
            >
              <Pencil class="size-4" />
            </button>
          </td>
        </tr>
      </tbody>
    </table>
  </AppCard>

  <AppDialog v-model:open="open" :title="editing ? local(editing.name_en, editing.name_ar) : t('assets.categories.add')">
    <form id="asset-category-form" class="grid gap-4 sm:grid-cols-2 [&>*]:min-w-0" @submit.prevent="save">
      <AppInput v-model="form.code" :label="t('assets.categories.code')" :error="errors.code" dir="ltr" required />
      <AppInput
        v-model="form.useful_life_months"
        type="number"
        min="1"
        max="600"
        step="1"
        dir="ltr"
        :label="t('assets.life_months')"
        :error="errors.useful_life_months"
        required
      />
      <AppInput v-model="form.name_en" :label="t('assets.name_en')" :error="errors.name_en" required />
      <AppInput v-model="form.name_ar" :label="t('assets.name_ar')" :error="errors.name_ar" dir="rtl" />
      <AppSelect
        v-model="form.account_id"
        class="sm:col-span-2"
        :label="t('assets.account')"
        :options="accounts.map((a) => ({ value: a.id, label: `${a.code} · ${local(a.name_en, a.name_ar)}` }))"
        :error="errors.account_id"
        required
      />
      <label v-if="editing" class="flex items-center gap-2 text-sm sm:col-span-2">
        <input v-model="form.is_active" type="checkbox" class="size-4 rounded border-line" />
        {{ t('assets.categories.in_use') }}
      </label>
    </form>
    <template #footer>
      <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
      <AppButton variant="primary" type="submit" form="asset-category-form" :loading="saving">{{ t('common.save') }}</AppButton>
    </template>
  </AppDialog>
</template>
