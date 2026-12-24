<script setup lang="ts">
import { Plus, Trash2 } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { errorMessage } from '@/app/http'
import { ask } from '@/composables/useAsk'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import AccountingTabs from '../components/AccountingTabs.vue'
import { accountingApi, type CostCenter } from '../api'
import { useBooks } from '../shared'

/**
 * Cost centers for journal lines: every department (named in HR; service income is tagged with
 * the department of its service on its own) and the ones accounting adds, such as Marketing.
 * Edited in place; one used in the books is switched off rather than deleted.
 */
const { t } = useI18n()
const toast = useToast()
const session = useSession()
const { local } = useBooks()
const canEdit = computed(() => session.can('accounting.manage'))

const centers = ref<CostCenter[] | null>(null)
const draft = reactive({ code: '', name_en: '', name_ar: '' })
const adding = ref(false)

onMounted(async () => {
  centers.value = await accountingApi.costCenters()
})

const departments = computed(() => (centers.value ?? []).filter((c) => c.department_id))
const others = computed(() => (centers.value ?? []).filter((c) => !c.department_id))

async function add(): Promise<void> {
  if (!draft.name_en.trim()) return
  adding.value = true
  try {
    const created = await accountingApi.createCostCenter({
      code: draft.code.trim() || null,
      name_en: draft.name_en.trim(),
      name_ar: draft.name_ar.trim() || null,
    })
    centers.value = [...(centers.value ?? []), created]
    Object.assign(draft, { code: '', name_en: '', name_ar: '' })
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    adding.value = false
  }
}

async function update(center: CostCenter, changes: Partial<CostCenter>): Promise<void> {
  try {
    Object.assign(center, await accountingApi.updateCostCenter(center.id, changes))
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  }
}

async function remove(center: CostCenter): Promise<void> {
  if (!(await ask.confirm(t('cost_centers.confirm_delete', { name: local(center.name_en, center.name_ar) })))) return
  try {
    await accountingApi.deleteCostCenter(center.id)
    centers.value = (centers.value ?? []).filter((c) => c.id !== center.id)
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  }
}
</script>

<template>
  <div>
    <PageHeader :title="t('nav.accounting')" :subtitle="t('cost_centers.subtitle')" />
    <AccountingTabs />

    <div v-if="!centers" class="grid h-40 place-items-center"><AppSpinner class="size-6 text-muted" /></div>
    <div v-else class="grid gap-5">
      <AppCard :padded="false">
        <h2 class="border-b border-line px-4 py-3 text-sm font-semibold">{{ t('cost_centers.own') }}</h2>
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-line text-xs text-muted">
              <th class="w-32 px-4 py-2 text-start font-semibold">{{ t('cost_centers.code') }}</th>
              <th class="px-4 py-2 text-start font-semibold">{{ t('categories.name_en') }}</th>
              <th class="px-4 py-2 text-start font-semibold">{{ t('categories.name_ar') }}</th>
              <th class="w-24 px-4 py-2 text-start font-semibold">{{ t('common.active') }}</th>
              <th class="w-12" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="c in others" :key="c.id" class="border-b border-line">
              <td class="px-4 py-2">
                <input
                  :value="c.code"
                  dir="ltr"
                  class="h-9 w-full rounded-lg border border-transparent px-2 hover:border-line focus:border-primary focus:outline-none"
                  :disabled="!canEdit"
                  :aria-label="t('cost_centers.code')"
                  @change="update(c, { code: ($event.target as HTMLInputElement).value || null })"
                />
              </td>
              <td class="px-4 py-2">
                <input
                  :value="c.name_en"
                  class="h-9 w-full rounded-lg border border-transparent px-2 hover:border-line focus:border-primary focus:outline-none"
                  :disabled="!canEdit"
                  :aria-label="t('categories.name_en')"
                  @change="
                    ($event.target as HTMLInputElement).value.trim() &&
                    update(c, { name_en: ($event.target as HTMLInputElement).value.trim() })
                  "
                />
              </td>
              <td class="px-4 py-2">
                <input
                  :value="c.name_ar"
                  dir="rtl"
                  class="h-9 w-full rounded-lg border border-transparent px-2 hover:border-line focus:border-primary focus:outline-none"
                  :disabled="!canEdit"
                  :aria-label="t('categories.name_ar')"
                  @change="update(c, { name_ar: ($event.target as HTMLInputElement).value || null })"
                />
              </td>
              <td class="px-4 py-2">
                <input
                  type="checkbox"
                  class="size-4 accent-primary"
                  :checked="c.is_active"
                  :disabled="!canEdit"
                  :aria-label="t('common.active')"
                  @change="update(c, { is_active: ($event.target as HTMLInputElement).checked })"
                />
              </td>
              <td class="px-2 py-2">
                <button
                  v-if="canEdit && !c.used"
                  type="button"
                  class="grid size-8 place-items-center rounded-lg text-subtle hover:bg-danger-soft hover:text-danger"
                  :aria-label="t('common.delete')"
                  @click="remove(c)"
                >
                  <Trash2 class="size-4" />
                </button>
              </td>
            </tr>
            <tr v-if="!others.length">
              <td colspan="5" class="px-4 py-6 text-center text-muted">{{ t('cost_centers.none_own') }}</td>
            </tr>
          </tbody>
        </table>
        <form v-if="canEdit" class="flex flex-wrap items-center gap-2 p-4" @submit.prevent="add">
          <input
            v-model="draft.code"
            dir="ltr"
            class="h-10 w-28 rounded-lg border border-line px-3 text-sm"
            :placeholder="t('cost_centers.code')"
          />
          <input
            v-model="draft.name_en"
            class="h-10 min-w-48 flex-1 rounded-lg border border-line px-3 text-sm"
            :placeholder="t('categories.name_en')"
          />
          <input
            v-model="draft.name_ar"
            dir="rtl"
            class="h-10 min-w-48 flex-1 rounded-lg border border-line px-3 text-sm"
            :placeholder="t('categories.name_ar')"
          />
          <AppButton type="submit" variant="primary" :icon="Plus" :loading="adding" :disabled="!draft.name_en.trim()">{{
            t('cost_centers.add')
          }}</AppButton>
        </form>
      </AppCard>

      <AppCard :padded="false">
        <h2 class="border-b border-line px-4 py-3 text-sm font-semibold">{{ t('cost_centers.departments') }}</h2>
        <p class="border-b border-line px-4 py-2 text-xs text-muted">{{ t('cost_centers.departments_hint') }}</p>
        <table class="w-full text-sm">
          <tbody>
            <tr v-for="c in departments" :key="c.id" class="border-b border-line last:border-0">
              <td class="w-32 px-4 py-2">
                <input
                  :value="c.code"
                  dir="ltr"
                  class="h-9 w-full rounded-lg border border-transparent px-2 hover:border-line focus:border-primary focus:outline-none"
                  :disabled="!canEdit"
                  :aria-label="t('cost_centers.code')"
                  @change="update(c, { code: ($event.target as HTMLInputElement).value || null })"
                />
              </td>
              <td class="px-4 py-2">{{ local(c.name_en, c.name_ar) }}</td>
              <td class="w-28 px-4 py-2 text-end">
                <AppBadge v-if="!c.is_active" tone="neutral">{{ t('cost_centers.off') }}</AppBadge>
              </td>
            </tr>
          </tbody>
        </table>
      </AppCard>
    </div>
  </div>
</template>
