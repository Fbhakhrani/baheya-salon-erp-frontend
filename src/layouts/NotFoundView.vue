<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'

const { t } = useI18n()
</script>

<template>
  <div class="grid min-h-dvh place-items-center p-6 text-center">
    <div>
      <p class="text-6xl font-bold text-line-strong">404</p>
      <h1 class="mt-4 text-xl font-semibold">{{ t('common.not_found') }}</h1>
      <AppButton class="mt-6" variant="primary" :to="{ name: 'dashboard' }">{{ t('common.go_home') }}</AppButton>
    </div>
  </div>
</template>
