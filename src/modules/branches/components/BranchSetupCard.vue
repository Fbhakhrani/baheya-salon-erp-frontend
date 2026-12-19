<script setup lang="ts">
import { CopyPlus, FileCheck2, Scissors, UserCog, Users, Warehouse } from 'lucide-vue-next'
import { reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage } from '@/app/http'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import { useLocalName } from '@/composables/useLocalName'
import { useToast } from '@/composables/useToast'
import { branchesApi, type CopyWhat } from '@/modules/branches/api'
import type { Branch, BranchSetup } from '@/types/api'

/**
 * How far a branch is set up: its services, staff, users, warehouse and e-invoicing; making its
 * warehouse, and copying services and staff from another branch.
 */
const setup = defineModel<BranchSetup>('setup', { required: true })

const props = defineProps<{ branchId: string; others: Branch[]; canEdit: boolean }>()

const { t } = useI18n()
const toast = useToast()
const local = useLocalName()

const branchOptions = () => props.others.map((b) => ({ value: b.id, label: `${local(b)} (${b.code})` }))

const copyOpen = ref(false)
const copyFrom = ref<string | null>(null)
const copyWhat = reactive<Record<CopyWhat, boolean>>({ services: true, staff: false })
const copying = ref(false)

function openCopy(): void {
  copyFrom.value = props.others.find((b) => b.is_active)?.id ?? null
  copyWhat.services = true
  copyWhat.staff = false
  copyOpen.value = true
}

async function runCopy(): Promise<void> {
  if (!copyFrom.value) return
  const what = (Object.keys(copyWhat) as CopyWhat[]).filter((k) => copyWhat[k])
  if (!what.length) return
  copying.value = true
  try {
    const result = await branchesApi.copy(props.branchId, copyFrom.value, what)
    setup.value = result.setup
    toast.success(t('branches.copy.done', { services: result.copied.services, staff: result.copied.staff }))
    copyOpen.value = false
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    copying.value = false
  }
}

const makingWarehouse = ref(false)
async function makeWarehouse(): Promise<void> {
  makingWarehouse.value = true
  try {
    setup.value = await branchesApi.makeWarehouse(props.branchId)
    toast.success(t('branches.setup.warehouse_made'))
  } finally {
    makingWarehouse.value = false
  }
}

const zatcaTone = (s: string | undefined) => (s === 'active' ? 'success' : s === 'failed' ? 'danger' : 'warning')
</script>

<template>
  <div>
    <AppCard :title="t('branches.setup.title')" :padded="false">
      <ul class="divide-y divide-line">
        <li class="flex items-center gap-3 px-5 py-3.5">
          <Scissors class="size-4 shrink-0 text-subtle" />
          <span class="min-w-0 flex-1">
            <span class="block text-sm font-medium text-ink">{{ t('branches.setup.services_n', { n: setup.services }) }}</span>
            <span class="block text-xs text-muted">{{ t('branches.setup.services_hint') }}</span>
          </span>
          <AppButton size="sm" variant="ghost" :to="{ name: 'services' }">{{ t('branches.setup.open') }}</AppButton>
        </li>
        <li class="flex items-center gap-3 px-5 py-3.5">
          <UserCog class="size-4 shrink-0 text-subtle" />
          <span class="min-w-0 flex-1">
            <span class="block text-sm font-medium text-ink">{{ t('branches.setup.staff_n', { n: setup.staff }) }}</span>
            <span class="block text-xs text-muted">{{ t('branches.setup.staff_hint') }}</span>
          </span>
          <AppButton size="sm" variant="ghost" :to="{ name: 'staff' }">{{ t('branches.setup.open') }}</AppButton>
        </li>
        <li class="flex items-center gap-3 px-5 py-3.5">
          <Users class="size-4 shrink-0 text-subtle" />
          <span class="min-w-0 flex-1">
            <span class="block text-sm font-medium text-ink">{{ t('branches.setup.users_n', { n: setup.users }) }}</span>
            <span class="block text-xs text-muted">{{ t('branches.setup.users_hint') }}</span>
          </span>
        </li>
        <li class="flex items-center gap-3 px-5 py-3.5">
          <Warehouse class="size-4 shrink-0" :class="setup.warehouse ? 'text-subtle' : 'text-warning'" />
          <span class="min-w-0 flex-1">
            <span class="block text-sm font-medium text-ink">{{
              setup.warehouse ? local(setup.warehouse) : t('branches.setup.warehouse_missing')
            }}</span>
            <span class="block text-xs text-muted">{{
              setup.warehouse ? t('branches.setup.warehouse_hint', { code: setup.warehouse.code }) : t('branches.setup.warehouse_needed')
            }}</span>
          </span>
          <AppButton v-if="setup.warehouse" size="sm" variant="ghost" :to="{ name: 'inventory.warehouses' }">{{
            t('branches.setup.open')
          }}</AppButton>
          <AppButton v-else-if="canEdit" size="sm" :loading="makingWarehouse" @click="makeWarehouse">{{
            t('branches.setup.make_warehouse')
          }}</AppButton>
        </li>
        <li class="flex items-center gap-3 px-5 py-3.5">
          <FileCheck2 class="size-4 shrink-0 text-subtle" />
          <span class="min-w-0 flex-1">
            <span class="block text-sm font-medium text-ink">{{ t('branches.setup.zatca') }}</span>
            <AppBadge :tone="setup.zatca ? zatcaTone(setup.zatca.status) : 'neutral'" class="mt-1">{{
              setup.zatca ? t(`branches.zatca.${setup.zatca.status}`) : t('branches.zatca.none')
            }}</AppBadge>
          </span>
          <AppButton size="sm" variant="ghost" :to="{ name: 'zatca' }">{{ t('branches.setup.open') }}</AppButton>
        </li>
      </ul>
      <div v-if="canEdit && others.length" class="border-t border-line p-4">
        <AppButton block :icon="CopyPlus" @click="openCopy">{{ t('branches.copy.button') }}</AppButton>
      </div>
    </AppCard>
    <AppDialog v-model:open="copyOpen" :title="t('branches.copy.title')">
      <div class="space-y-4">
        <p class="text-sm text-muted">{{ t('branches.copy.hint_existing') }}</p>
        <AppSelect v-model="copyFrom" :options="branchOptions()" :label="t('branches.copy.from')" />
        <AppCheckbox v-model="copyWhat.services" :label="t('branches.copy.services')" :description="t('branches.copy.services_hint')" />
        <AppCheckbox v-model="copyWhat.staff" :label="t('branches.copy.staff')" :description="t('branches.copy.staff_hint')" />
      </div>
      <template #footer>
        <AppButton @click="copyOpen = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" :loading="copying" :disabled="!copyFrom || (!copyWhat.services && !copyWhat.staff)" @click="runCopy">{{
          t('branches.copy.run')
        }}</AppButton>
      </template>
    </AppDialog>
  </div>
</template>
