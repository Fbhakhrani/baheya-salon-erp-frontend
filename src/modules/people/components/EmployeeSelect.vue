<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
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
</script>

<template>
  <AppSelect v-model="model" :options="options" :label="label" :error="error" :required="required" :placeholder="placeholder ?? '—'" />
</template>
