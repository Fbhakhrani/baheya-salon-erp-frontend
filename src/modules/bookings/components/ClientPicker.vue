<script setup lang="ts">
import { watchDebounced } from '@vueuse/core'
import { AlertTriangle, Search, UserPlus, X } from 'lucide-vue-next'
import { ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import AppInput from '@/components/ui/AppInput.vue'
import { useFormat } from '@/composables/useFormat'
import { bookingsApi } from '@/modules/bookings/api'
import type { NewClient, PickedClient } from '@/modules/bookings/types'
import type { Client } from '@/types/api'

const client = defineModel<PickedClient | null>('client', { default: null })
const newClient = defineModel<NewClient | null>('newClient', { default: null })
const guestName = defineModel<string | null>('guestName', { default: null })
/**
 * Find the client by name or mobile, or add a new one with a name and mobile. For walk-ins a
 * name alone is enough.
 */
defineProps<{ allowGuest?: boolean; error?: string; errors?: Record<string, string> }>()
const { t, locale } = useI18n()
const format = useFormat()
const id = useId()
const term = ref('')
const results = ref<Client[]>([])
const open = ref(false)
const highlighted = ref(0)
const searching = ref(false)

watchDebounced(
  term,
  async (value) => {
    if (value.trim().length < 2) {
      results.value = []
      open.value = false
      return
    }
    searching.value = true
    try {
      results.value = await bookingsApi.findClients(value)
      highlighted.value = 0
      open.value = true
    } finally {
      searching.value = false
    }
  },
  { debounce: 250 },
)

function pick(found: Client | undefined): void {
  if (!found) return
  client.value = {
    id: found.id,
    code: found.code,
    full_name: found.full_name,
    full_name_ar: found.full_name_ar,
    mobile: found.mobile,
    gender: found.gender,
    allergies: found.allergies,
    notes: found.notes,
  }
  newClient.value = null
  guestName.value = null
  term.value = ''
  open.value = false
}

function startNew(): void {
  const digits = term.value.replace(/[^\d+]/g, '')
  const isMobile = digits.length >= 6
  newClient.value = { first_name: isMobile ? '' : term.value.trim(), last_name: '', mobile: isMobile ? digits : '' }
  client.value = null
  guestName.value = null
  term.value = ''
  open.value = false
}

function startGuest(): void {
  guestName.value = term.value.trim() || ''
  client.value = null
  newClient.value = null
  term.value = ''
  open.value = false
}

function clear(): void {
  client.value = null
  newClient.value = null
  guestName.value = null
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'ArrowDown') highlighted.value = Math.min(highlighted.value + 1, results.value.length - 1)
  else if (event.key === 'ArrowUp') highlighted.value = Math.max(highlighted.value - 1, 0)
  else if (event.key === 'Enter') pick(results.value[highlighted.value])
  else if (event.key === 'Escape') open.value = false
  else return
  event.preventDefault()
}

const name = (c: { full_name: string; full_name_ar: string | null }) => (locale.value === 'ar' && c.full_name_ar) || c.full_name
</script>

<template>
  <div>
    <p class="mb-1.5 text-sm font-medium text-ink-soft">{{ t('bookings.client') }}</p>

    <!-- Chosen client -->
    <div v-if="client" class="flex items-start justify-between gap-3 rounded-lg border border-line bg-surface-muted/50 p-3">
      <div class="min-w-0">
        <p class="font-medium text-ink">{{ name(client) }}</p>
        <p class="text-sm text-muted" dir="ltr">{{ format.phone(client.mobile) }} · {{ client.code }}</p>
        <p v-if="client.allergies" class="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-danger">
          <AlertTriangle class="size-3.5 shrink-0" /> {{ t('bookings.allergies') }}: {{ client.allergies }}
        </p>
      </div>
      <button
        type="button"
        class="grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface"
        :aria-label="t('common.clear')"
        @click="clear"
      >
        <X class="size-4" />
      </button>
    </div>

    <!-- New client -->
    <div v-else-if="newClient" class="rounded-lg border border-line p-3">
      <div class="mb-2 flex items-center justify-between">
        <p class="text-sm font-medium text-ink">{{ t('bookings.new_client') }}</p>
        <button type="button" class="text-xs text-muted hover:text-ink" @click="clear">{{ t('bookings.find_instead') }}</button>
      </div>
      <div class="grid gap-3 sm:grid-cols-3">
        <AppInput v-model="newClient.first_name" :label="t('clients.first_name')" required :error="errors?.['client.first_name']" />
        <AppInput v-model="newClient.last_name" :label="t('clients.last_name')" :error="errors?.['client.last_name']" />
        <AppInput
          v-model="newClient.mobile"
          :label="t('clients.mobile')"
          type="tel"
          dir="ltr"
          required
          :error="errors?.['client.mobile']"
        />
      </div>
    </div>

    <!-- Walk-in who gives a name only -->
    <div v-else-if="guestName !== null" class="rounded-lg border border-line p-3">
      <div class="mb-2 flex items-center justify-between">
        <p class="text-sm font-medium text-ink">{{ t('bookings.guest') }}</p>
        <button type="button" class="text-xs text-muted hover:text-ink" @click="clear">{{ t('bookings.find_instead') }}</button>
      </div>
      <AppInput v-model="guestName" :label="t('bookings.guest_name')" :hint="t('bookings.guest_hint')" :error="errors?.guest_name" />
    </div>

    <!-- Search -->
    <div v-else class="relative">
      <div class="relative">
        <Search class="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
        <input
          :id="id"
          v-model="term"
          type="search"
          role="combobox"
          autocomplete="off"
          :aria-expanded="open"
          :aria-controls="`${id}-list`"
          :aria-label="t('bookings.client')"
          :placeholder="t('bookings.find_client')"
          class="h-10 w-full rounded-lg border bg-surface ps-9 pe-3 text-sm focus:border-primary focus:outline-none"
          :class="error ? 'border-danger' : 'border-line'"
          @keydown="onKeydown"
          @focus="open = results.length > 0"
        />
      </div>
      <ul
        v-if="open"
        :id="`${id}-list`"
        role="listbox"
        class="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-lg border border-line bg-surface py-1 shadow-lg"
      >
        <li
          v-for="(found, index) in results"
          :key="found.id"
          role="option"
          :aria-selected="index === highlighted"
          class="flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm"
          :class="index === highlighted ? 'bg-surface-muted' : ''"
          @mousedown.prevent="pick(found)"
          @mouseenter="highlighted = index"
        >
          <span class="truncate">{{ name(found) }}</span>
          <span class="shrink-0 text-xs text-muted" dir="ltr">{{ format.phone(found.mobile) }}</span>
        </li>
        <li v-if="!results.length && !searching" class="px-3 py-2 text-sm text-muted">{{ t('common.no_results') }}</li>
      </ul>
      <div class="mt-2 flex flex-wrap gap-3 text-sm">
        <button type="button" class="inline-flex items-center gap-1.5 text-primary hover:underline" @click="startNew">
          <UserPlus class="size-4" /> {{ t('bookings.add_new_client') }}
        </button>
        <button v-if="allowGuest" type="button" class="text-muted hover:text-ink hover:underline" @click="startGuest">
          {{ t('bookings.name_only') }}
        </button>
      </div>
      <p v-if="error" class="mt-1 text-xs text-danger" role="alert">{{ error }}</p>
    </div>
  </div>
</template>
