<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ACCOUNT_TYPES, type Account, type AccountType } from '../api'
import { postable, useBooks } from '../shared'

const model = defineModel<string | null>({ default: null })
/** A native select of the accounts that take entries, grouped by type. */
const props = defineProps<{ accounts: Account[]; types?: AccountType[]; placeholder?: string; invalid?: boolean; groups?: boolean }>()
const { t } = useI18n()
const { local } = useBooks()

const grouped = computed(() =>
  ACCOUNT_TYPES.filter((type) => !props.types || props.types.includes(type))
    .map((type) => ({
      type,
      accounts: props.groups
        ? props.accounts.filter((a) => a.is_group && a.type === type)
        : postable(props.accounts, [type]).concat(props.accounts.filter((a) => a.id === model.value && !a.is_active)),
    }))
    .filter((g) => g.accounts.length),
)
</script>

<template>
  <select v-model="model" class="h-10 w-full rounded-lg border bg-surface px-3 text-sm" :class="invalid ? 'border-danger' : 'border-line'">
    <option :value="null">{{ placeholder ?? t('accounting.pick_account') }}</option>
    <optgroup v-for="g in grouped" :key="g.type" :label="t(`accounting.types.${g.type}`)">
      <option v-for="a in g.accounts" :key="a.id" :value="a.id">{{ a.code }} · {{ local(a.name_en, a.name_ar) }}</option>
    </optgroup>
  </select>
</template>
