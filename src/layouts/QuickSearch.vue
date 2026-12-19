<script setup lang="ts">
import { onClickOutside, onKeyStroke, useDebounceFn } from '@vueuse/core'
import { FileText, Loader2, Search, User } from 'lucide-vue-next'
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { http } from '@/app/http'
import { useFormat } from '@/composables/useFormat'
import { useSession } from '@/modules/auth/session'
import type { Client, Invoice, Paginated } from '@/types/api'

/**
 * The search box in the top bar: clients by name, mobile or code, and invoices by number
 * or client. Ctrl K (⌘K) jumps to it; Enter opens the first result.
 */
const { t, locale } = useI18n()
const router = useRouter()
const session = useSession()
const { money, phone } = useFormat()

const text = ref('')
const open = ref(false)
const loading = ref(false)
const active = ref(0)
const clients = ref<Client[]>([])
const invoices = ref<Invoice[]>([])
const input = useTemplateRef('input')
const box = useTemplateRef('box')
onClickOutside(box, () => (open.value = false))

const canClients = computed(() => session.can('clients.view'))
const canInvoices = computed(() => session.can('sales.view'))

type Hit = { kind: 'client' | 'invoice'; id: string; title: string; sub: string }
const hits = computed<Hit[]>(() => [
  ...clients.value.map((c) => ({
    kind: 'client' as const,
    id: c.id,
    title: (locale.value === 'ar' && c.full_name_ar) || c.full_name,
    sub: `${c.code} · ${phone(c.mobile)}`,
  })),
  ...invoices.value.map((i) => ({
    kind: 'invoice' as const,
    id: i.id,
    title: i.code,
    sub: [(locale.value === 'ar' && i.client?.full_name_ar) || i.client?.full_name || i.guest_name, money(i.total)]
      .filter(Boolean)
      .join(' · '),
  })),
])

/** Which search field the text most likely means. */
function clientField(term: string): string {
  if (/^cl-?\d/i.test(term)) return 'code'
  if (/^[+\d\s]{3,}$/.test(term)) return 'mobile'
  if (term.includes('@')) return 'email'
  return 'name'
}
const looksLikeInvoice = (term: string): boolean => /^(inv|cn)\b|^(inv|cn)-?\d/i.test(term)

const query = (key: string, term: string): string => JSON.stringify({ fields: [{ key, values: [{ label: term }] }] })

let request = 0
const run = useDebounceFn(async (term: string) => {
  const mine = ++request
  active.value = 0
  // Clients come back fast; invoices (a much bigger table) fill in when ready.
  const clientsDone =
    canClients.value && !looksLikeInvoice(term)
      ? http
          .get<Paginated<Client>>('/clients', { params: { q: query(clientField(term), term), per_page: 5 } })
          .then(({ data }) => mine === request && (clients.value = data.data))
          .catch(() => mine === request && (clients.value = []))
      : Promise.resolve((clients.value = []))
  const invoicesDone = canInvoices.value
    ? http
        .get<Paginated<Invoice>>('/invoices', {
          params: { q: query(looksLikeInvoice(term) ? 'code' : 'client', term), per_page: 5, sort: '-created_at' },
        })
        .then(({ data }) => mine === request && (invoices.value = data.data))
        .catch(() => mine === request && (invoices.value = []))
    : Promise.resolve((invoices.value = []))
  await Promise.all([clientsDone, invoicesDone])
  if (mine === request) loading.value = false
}, 300)

watch(text, (value) => {
  const term = value.trim()
  if (term.length < 2) {
    request++
    clients.value = []
    invoices.value = []
    loading.value = false
    return
  }
  open.value = true
  loading.value = true
  void run(term)
})

function go(hit: Hit | undefined): void {
  if (!hit) return
  open.value = false
  text.value = ''
  input.value?.blur()
  void router.push(hit.kind === 'client' ? { name: 'clients.show', params: { id: hit.id } } : { name: 'invoice', params: { id: hit.id } })
}

function onKey(event: KeyboardEvent): void {
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    active.value = Math.min(active.value + 1, hits.value.length - 1)
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    active.value = Math.max(active.value - 1, 0)
  } else if (event.key === 'Enter') {
    event.preventDefault()
    go(hits.value[active.value])
  } else if (event.key === 'Escape') {
    open.value = false
    input.value?.blur()
  }
}

onKeyStroke(
  (e) => (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k',
  (e) => {
    e.preventDefault()
    input.value?.focus()
    input.value?.select()
    if (text.value.trim().length >= 2) open.value = true
  },
)
</script>

<template>
  <div v-if="canClients || canInvoices" ref="box" class="relative hidden lg:block">
    <label class="relative block">
      <Search class="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
      <input
        ref="input"
        v-model="text"
        type="search"
        :placeholder="t('common.search_everything')"
        :aria-label="t('common.search_everything')"
        autocomplete="off"
        class="h-9 w-64 rounded-lg border border-line bg-surface-muted ps-9 pe-14 text-sm focus:border-primary focus:outline-none"
        @focus="text.trim().length >= 2 && (open = true)"
        @keydown="onKey"
      />
      <kbd v-if="!text" class="absolute end-2 top-1/2 -translate-y-1/2 rounded bg-line px-1.5 py-0.5 text-[10px] text-muted">Ctrl K</kbd>
    </label>
    <div
      v-if="open && text.trim().length >= 2"
      class="absolute end-0 top-11 z-30 w-96 overflow-hidden rounded-xl border border-line bg-surface shadow-lg"
    >
      <p v-if="loading && !hits.length" class="flex items-center gap-2 px-4 py-3 text-sm text-muted">
        <Loader2 class="size-4 animate-spin" />{{ t('common.searching') }}
      </p>
      <p v-else-if="!hits.length" class="px-4 py-3 text-sm text-muted">{{ t('common.no_results') }}</p>
      <ul v-else class="max-h-96 overflow-y-auto py-1">
        <li v-for="(hit, index) in hits" :key="hit.kind + hit.id">
          <button
            type="button"
            class="flex w-full items-center gap-3 px-4 py-2 text-start"
            :class="index === active ? 'bg-surface-muted' : ''"
            @mouseenter="active = index"
            @click="go(hit)"
          >
            <User v-if="hit.kind === 'client'" class="size-4 shrink-0 text-subtle" />
            <FileText v-else class="size-4 shrink-0 text-subtle" />
            <span class="min-w-0">
              <span class="block truncate text-sm font-medium text-ink">{{ hit.title }}</span>
              <span class="block truncate text-xs text-muted" dir="auto">{{ hit.sub }}</span>
            </span>
            <span class="ms-auto text-[11px] text-subtle">{{ hit.kind === 'client' ? t('common.client') : t('common.invoice') }}</span>
          </button>
        </li>
      </ul>
    </div>
  </div>
</template>
