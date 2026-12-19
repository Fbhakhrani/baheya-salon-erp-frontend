<script setup lang="ts">
import { onMounted, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppSelect from '@/components/ui/AppSelect.vue'
import { useBooks } from '@/modules/accounting/shared'
import type { SupplierOption } from '../api'
import { useSuppliers } from '../shared'

const model = defineModel<string | null>({ required: true })
/** Picks one of the active suppliers. */
withDefaults(defineProps<{ label?: string; error?: string; required?: boolean }>(), { label: undefined, error: undefined, required: true })
/** The chosen supplier in full (payment terms and so on), once known. */
const emit = defineEmits<{ supplier: [supplier: SupplierOption | null] }>()

const { t } = useI18n()
const { local } = useBooks()
const { suppliers, load, byId } = useSuppliers()
onMounted(load)
watch([model, suppliers], () => emit('supplier', (model.value && byId.value.get(model.value)) || null), { immediate: true })
</script>

<template>
  <AppSelect
    v-model="model"
    :label="label ?? t('purchasing.supplier')"
    :placeholder="t('purchasing.choose_supplier')"
    :options="suppliers.map((s) => ({ value: s.id, label: local(s.name_en, s.name_ar) }))"
    :error="error"
    :required="required"
  />
</template>
