<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'

export interface FavoriteFormValues {
  nameEn: string
  nameAr: string
  isDefault: boolean
  isShared: boolean
}

export interface FavoriteFormErrors {
  en?: string
  ar?: string
  general?: string
}

/** Names, default and sharing of a favorite; used to save a new one and to edit one. */
const form = defineModel<FavoriteFormValues>({ required: true })
defineProps<{ saving: boolean; errors: FavoriteFormErrors; submitLabel: string }>()
const emit = defineEmits<{ submit: []; cancel: [] }>()

const { t } = useI18n()
</script>

<template>
  <form class="space-y-2.5 px-3 pt-1 pb-2" @submit.prevent="emit('submit')" @keydown.escape.stop="emit('cancel')">
    <label class="block">
      <span class="mb-1 block text-xs font-medium text-ink-soft">{{ t('search.favorite_name_en') }}</span>
      <input
        v-model="form.nameEn"
        dir="ltr"
        maxlength="120"
        class="h-9 w-full rounded-lg border bg-surface px-3 text-sm focus:border-primary focus:outline-none"
        :class="errors.en ? 'border-danger' : 'border-line'"
      />
      <span v-if="errors.en" class="mt-1 block text-xs text-danger">{{ errors.en }}</span>
    </label>
    <label class="block">
      <span class="mb-1 block text-xs font-medium text-ink-soft">{{ t('search.favorite_name_ar') }}</span>
      <input
        v-model="form.nameAr"
        dir="rtl"
        maxlength="120"
        class="h-9 w-full rounded-lg border bg-surface px-3 text-sm focus:border-primary focus:outline-none"
        :class="errors.ar ? 'border-danger' : 'border-line'"
      />
      <span v-if="errors.ar" class="mt-1 block text-xs text-danger">{{ errors.ar }}</span>
    </label>
    <p class="text-xs text-muted">{{ t('search.one_name_enough') }}</p>
    <AppCheckbox v-model="form.isDefault" :label="t('search.default_filter')" />
    <AppCheckbox v-model="form.isShared" :label="t('search.share_with_team')" />
    <p v-if="errors.general" class="text-xs text-danger">{{ errors.general }}</p>
    <div class="flex gap-2">
      <AppButton type="submit" variant="primary" size="sm" :loading="saving">{{ submitLabel }}</AppButton>
      <AppButton size="sm" @click="emit('cancel')">{{ t('common.cancel') }}</AppButton>
    </div>
  </form>
</template>
