<script setup lang="ts">
import { History } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import { openChatter } from './api'

/** Opens a record's chatter in the side panel, for records shown in a list or a dialog. */
const props = defineProps<{ type: string; id: string; title?: string; label?: boolean }>()
const { t } = useI18n()
</script>

<template>
  <button
    type="button"
    class="inline-flex items-center gap-1.5 rounded-lg text-sm text-ink-soft hover:text-ink"
    :class="label ? 'h-8 border border-line px-3 hover:bg-surface-muted' : 'grid size-8 place-items-center hover:bg-surface-muted'"
    :aria-label="t('chatter.title')"
    :title="t('chatter.title')"
    @click.stop="openChatter(props.type, props.id, props.title)"
  >
    <History class="size-4" />
    <span v-if="label">{{ t('chatter.history') }}</span>
  </button>
</template>
