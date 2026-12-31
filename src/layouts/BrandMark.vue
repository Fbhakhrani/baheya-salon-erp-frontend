<script setup lang="ts">
import { computed, watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'
import { brand, brandName } from '@/app/brand'
import { useSession } from '@/modules/auth/session'

defineProps<{ inverted?: boolean }>()

const { locale } = useI18n()
const session = useSession()

/** The company's name: from its record once signed in, the configured name before. */
const name = computed(() => session.companyName(locale.value) || brandName(locale.value))

watchEffect(() => {
  document.title = name.value
})
</script>

<template>
  <div class="flex items-center gap-2.5">
    <img :src="brand.assets.appIcon" alt="" class="size-8" :class="inverted ? 'rounded-lg ring-1 ring-white/40' : ''" />
    <span class="text-lg font-semibold tracking-tight" :class="inverted ? 'text-white' : 'text-ink'">{{ name }}</span>
  </div>
</template>
