<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import { hrApi } from '../api'
import type { EmployeeOption } from '../types'
import { usePeople } from '../util'

const model = defineModel<string | null>()
const props = defineProps<{
  label?: string
  error?: string
  required?: boolean
  placeholder?: string
  branchId?: string | null
  exclude?: string | null
}>()
/** The employee chosen, with her branch, for forms that care where she works. */
const emit = defineEmits<{ picked: [employee: EmployeeOption | null] }>()

const { name } = usePeople()
const employees = ref<EmployeeOption[]>([])
let cache: Promise<EmployeeOption[]> | null = null

const options = computed(() =>
  employees.value
    .filter((e) => (!props.branchId || e.branch_id === props.branchId) && e.id !== props.exclude)
    .map((e) => ({ value: e.id, label: `${name(e)} · ${e.code}` })),
)

onMounted(async () => {
  cache ??= hrApi.options()
  employees.value = await cache
})
watch([model, employees], () => emit('picked', employees.value.find((e) => e.id === model.value) ?? null))
</script>

<template>
  <AppSelect v-model="model" :options="options" :label="label" :error="error" :required="required" :placeholder="placeholder ?? '—'" />
</template>
