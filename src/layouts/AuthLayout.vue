<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { brand, brandName } from '@/app/brand'
import AuthScene from '@/layouts/AuthScene.vue'
import BrandMark from '@/layouts/BrandMark.vue'
import LanguageSwitch from '@/layouts/LanguageSwitch.vue'

const { t, locale } = useI18n()
const name = computed(() => brandName(locale.value))
</script>

<template>
  <div class="grid min-h-dvh lg:grid-cols-[1fr_minmax(0,560px)]">
    <aside class="relative hidden overflow-hidden bg-primary p-12 text-white lg:flex lg:flex-col lg:justify-between">
      <img :src="brand.assets.logoOnDark" :alt="name" class="relative z-10 w-64" />
      <AuthScene v-if="brand.animatedSignIn" class="-mx-6 my-6 flex-1" />
      <div class="relative z-10 max-w-md">
        <h2 class="text-3xl leading-tight font-semibold">{{ t('auth.business_welcome', { name }) }}</h2>
        <p class="mt-4 text-white/70">{{ t('auth.business_text') }}</p>
      </div>
      <p class="relative z-10 mt-8 text-xs text-white/50">© {{ new Date().getFullYear() }} · {{ name }}</p>
    </aside>
    <main class="flex flex-col px-6 py-8 sm:px-12">
      <div class="flex items-center justify-between">
        <BrandMark class="lg:invisible" />
        <LanguageSwitch />
      </div>
      <div class="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
        <RouterView />
      </div>
    </main>
  </div>
</template>
