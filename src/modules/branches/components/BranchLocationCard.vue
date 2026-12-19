<script setup lang="ts">
import { ExternalLink, LocateFixed } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppInput from '@/components/ui/AppInput.vue'
import { useToast } from '@/composables/useToast'

/** Where the branch is, and how near staff must be to punch in by phone; taken from this device if wanted. */
const latitude = defineModel<number | string | null>('latitude', { required: true })
const longitude = defineModel<number | string | null>('longitude', { required: true })
const radius = defineModel<number | string | null>('radius', { required: true })

defineProps<{ errors: Record<string, string>; canEdit: boolean }>()

const { t } = useI18n()
const toast = useToast()

const locating = ref(false)
function useMyLocation(): void {
  if (!navigator.geolocation) return toast.error(t('branches.location.unavailable'))
  locating.value = true
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      latitude.value = Math.round(pos.coords.latitude * 1e7) / 1e7
      longitude.value = Math.round(pos.coords.longitude * 1e7) / 1e7
      locating.value = false
    },
    () => {
      toast.error(t('branches.location.denied'))
      locating.value = false
    },
    { enableHighAccuracy: true, timeout: 10000 },
  )
}
const mapLink = computed(() =>
  latitude.value != null && longitude.value != null ? `https://www.google.com/maps?q=${latitude.value},${longitude.value}` : null,
)
</script>

<template>
  <AppCard :title="t('branches.sections.location')">
    <p class="mb-4 text-sm text-muted">{{ t('branches.location.hint') }}</p>
    <div class="grid gap-4 sm:grid-cols-3">
      <AppInput v-model="latitude" :label="t('branches.location.latitude')" :error="errors.latitude" dir="ltr" inputmode="decimal" />
      <AppInput v-model="longitude" :label="t('branches.location.longitude')" :error="errors.longitude" dir="ltr" inputmode="decimal" />
      <AppInput
        v-model="radius"
        :label="t('branches.location.radius')"
        :error="errors.attendance_radius"
        type="number"
        min="20"
        max="5000"
        dir="ltr"
      />
    </div>
    <div class="mt-3 flex flex-wrap gap-2">
      <AppButton size="sm" :icon="LocateFixed" :loading="locating" :disabled="!canEdit" @click="useMyLocation">{{
        t('branches.location.use_mine')
      }}</AppButton>
      <a
        v-if="mapLink"
        :href="mapLink"
        target="_blank"
        rel="noopener"
        class="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm text-primary hover:bg-surface-muted"
        ><ExternalLink class="size-3.5" />{{ t('branches.location.open_map') }}</a
      >
    </div>
  </AppCard>
</template>
