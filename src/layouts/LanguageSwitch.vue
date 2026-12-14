<script setup lang="ts">
import { Languages } from 'lucide-vue-next'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { setLocale } from '@/app/i18n'

const { locale } = useI18n()
const next = computed(() => (locale.value === 'ar' ? 'en' : 'ar'))
</script>

<template>
  <button
    type="button"
    class="inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-surface px-3 text-sm text-ink hover:bg-surface-muted"
    @click="setLocale(next)"
  >
    <Languages class="size-4" />
    {{ next === 'ar' ? 'العربية' : 'English' }}
  </button>
</template>
