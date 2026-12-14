<script setup lang="ts">
import { Crown, Layers } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import { useFormat } from '@/composables/useFormat'
import type { ClientPackage } from '@/types/api'

/** The client's prepaid sessions and memberships in force: sessions left to use, member discount. */
defineProps<{ packages: ClientPackage[]; usedItems: Record<string, number> }>()
const emit = defineEmits<{ useItem: [owned: ClientPackage, item: NonNullable<ClientPackage['items']>[number]] }>()

const { t, locale } = useI18n()
const format = useFormat()
const local = (item: { name_en: string; name_ar: string | null } | null) =>
  item ? (locale.value === 'ar' && item.name_ar) || item.name_en : ''
</script>

<template>
  <ul v-if="packages.length" class="mt-3 flex flex-col gap-2">
    <li v-for="owned in packages" :key="owned.id" class="rounded-lg border border-info/30 bg-info-soft/40 px-3 py-2 text-sm">
      <div class="flex items-center justify-between gap-2">
        <span class="flex items-center gap-1.5 font-medium text-ink">
          <component :is="owned.kind === 'membership' ? Crown : Layers" class="size-3.5 text-info" /> {{ local(owned) }}
        </span>
        <span v-if="owned.expires_on" class="text-xs text-muted">{{ t('offers.until', { date: format.date(owned.expires_on) }) }}</span>
      </div>
      <p v-if="owned.discount_percent" class="text-xs text-info">
        {{
          t('offers.member_discount', {
            percent: Number(owned.discount_percent),
            on: t(`offers.applies.${owned.discount_applies ?? 'all'}`),
          })
        }}
      </p>
      <ul v-if="owned.items?.length" class="mt-1 flex flex-col gap-1">
        <li v-for="item in owned.items" :key="item.id" class="flex items-center justify-between gap-2 text-xs">
          <span>{{ local(item.service) }} · {{ t('gift.sessions_left', { n: item.remaining - (usedItems[item.id] ?? 0) }) }}</span>
          <button
            type="button"
            class="rounded border border-line bg-surface px-2 py-0.5 hover:border-primary disabled:opacity-40"
            :disabled="item.remaining - (usedItems[item.id] ?? 0) <= 0"
            @click="emit('useItem', owned, item)"
          >
            {{ t('gift.use') }}
          </button>
        </li>
      </ul>
    </li>
  </ul>
</template>
