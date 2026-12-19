<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import { question } from '@/composables/useAsk'

/** Shows the question asked with ask.confirm / ask.note. */
const { t } = useI18n()
const text = ref('')
const box = useTemplateRef<HTMLTextAreaElement>('box')
const ok = useTemplateRef<InstanceType<typeof AppButton>>('ok')

const open = computed({
  get: () => question.value !== null,
  set: (value) => {
    if (!value) answer(question.value?.input ? null : false)
  },
})

watch(question, async (q) => {
  text.value = ''
  if (!q) return
  await nextTick()
  if (q.input) box.value?.focus()
  else (ok.value?.$el as HTMLElement | undefined)?.focus()
})

function answer(value: string | boolean | null): void {
  const q = question.value
  if (!q) return
  question.value = null
  q.resolve(value)
}

function accept(): void {
  if (question.value?.input) {
    if (question.value.required && !text.value.trim()) return
    answer(text.value.trim())
  } else answer(true)
}
</script>

<template>
  <AppDialog v-model:open="open" :title="question?.input ? t('common.add_note') : t('common.are_you_sure')">
    <p class="text-sm whitespace-pre-line text-ink">{{ question?.message }}</p>
    <textarea
      v-if="question?.input"
      ref="box"
      v-model="text"
      rows="3"
      class="mt-3 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm focus:border-primary focus:outline-none"
      @keydown.enter.ctrl.prevent="accept"
    />
    <template #footer>
      <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
      <AppButton
        ref="ok"
        :variant="question?.danger && !question?.input ? 'danger' : 'primary'"
        :disabled="!!question?.required && !text.trim()"
        @click="accept"
        >{{ t('common.ok') }}</AppButton
      >
    </template>
  </AppDialog>
</template>
