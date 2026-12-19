<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'

/** Cancelling a visit, with an optional reason. */
const open = defineModel<boolean>('open', { required: true })

const emit = defineEmits<{ confirm: [reason: string | undefined] }>()

const { t } = useI18n()
const reason = ref('')

watch(open, (now) => {
  if (now) reason.value = ''
})

function confirm(): void {
  open.value = false
  emit('confirm', reason.value || undefined)
}
</script>

<template>
  <AppDialog v-model:open="open" :title="t('desk.cancel')">
    <label class="block">
      <span class="mb-1.5 block text-sm font-medium text-ink-soft">{{ t('desk.cancel_reason') }}</span>
      <input v-model="reason" type="text" maxlength="255" class="h-10 w-full rounded-lg border border-line px-3 text-sm" />
    </label>
    <template #footer>
      <AppButton @click="open = false">{{ t('common.back') }}</AppButton>
      <AppButton variant="danger" @click="confirm">{{ t('desk.cancel') }}</AppButton>
    </template>
  </AppDialog>
</template>
