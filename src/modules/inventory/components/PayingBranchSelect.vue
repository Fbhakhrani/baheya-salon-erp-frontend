<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import AppSelect from '@/components/ui/AppSelect.vue'
import { useBookingBranch } from '@/modules/bookings/useBookingBranch'
import { useBooks } from '@/modules/accounting/shared'
import type { Warehouse } from '../types'

const model = defineModel<string>({ required: true })
/**
 * The branch that pays for goods received or found in a company warehouse (one of no branch):
 * they stay on its books until sent out. Shown only for such a warehouse.
 */
const props = defineProps<{ warehouse: Warehouse | null | undefined; error?: string; hint?: string }>()
const { t } = useI18n()
const { local } = useBooks()
const { branches, load } = useBookingBranch()

const shown = computed(() => !!props.warehouse && props.warehouse.branch_id === null)

onMounted(() => void load().catch(() => undefined))
</script>

<template>
  <AppSelect
    v-if="shown"
    v-model="model"
    :label="t('inventory.paying_branch')"
    :hint="hint ?? t('inventory.paying_branch_hint')"
    :options="[
      { value: '', label: t('inventory.choose_paying_branch') },
      ...branches.map((b) => ({ value: b.id, label: local(b.name_en, b.name_ar) })),
    ]"
    :error="error"
    required
  />
</template>
