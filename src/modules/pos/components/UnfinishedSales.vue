<script setup lang="ts">
import { watchDebounced } from '@vueuse/core'
import { Lock, Search, Trash2 } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import { useFormat } from '@/composables/useFormat'
import { posApi, type PosDraftFilters, type PosDraftPage, type PosDraftRow } from '@/modules/pos/api'

const open = defineModel<boolean>('open', { required: true })
/**
 * The branch's unfinished sales, however many: search by client, mobile or item, filter by
 * cashier, age and held times, sort, and load more a page at a time.
 */
const props = defineProps<{ branchId: string; current: string }>()
const emit = defineEmits<{ resume: [id: string]; changed: [] }>()
const { t } = useI18n()
const format = useFormat()

const q = ref('')
const age = ref<PosDraftFilters['age']>(null)
const cashier = ref<string | null>(null)
const held = ref(false)
const sort = ref<NonNullable<PosDraftFilters['sort']>>('newest')
const rows = ref<PosDraftRow[]>([])
const meta = ref<PosDraftPage['meta'] | null>(null)
const loading = ref(false)
let request = 0

async function load(page = 1): Promise<void> {
  const mine = ++request
  loading.value = true
  try {
    const res = await posApi.drafts(props.branchId, {
      q: q.value.trim() || undefined,
      age: age.value,
      user_id: cashier.value,
      held: held.value,
      sort: sort.value,
      except: props.current,
      page,
      per_page: 30,
    })
    if (mine !== request) return
    rows.value = page === 1 ? res.data : [...rows.value, ...res.data]
    meta.value = res.meta
  } finally {
    if (mine === request) loading.value = false
  }
}

watch(open, (isOpen) => {
  if (isOpen) void load()
})
watch([age, cashier, held, sort], () => void load())
watchDebounced(q, () => void load(), { debounce: 300 })

const ages = computed(() => [
  { key: null, label: t('pos.drafts.ages.all'), n: meta.value?.all },
  { key: 'hour' as const, label: t('pos.drafts.ages.hour'), n: meta.value?.ages.hour },
  { key: 'today' as const, label: t('pos.drafts.ages.today'), n: meta.value?.ages.today },
  { key: 'older' as const, label: t('pos.drafts.ages.older'), n: meta.value?.ages.older },
])
const filtered = computed(() => !!(q.value.trim() || age.value || cashier.value || held.value))
function reset(): void {
  q.value = ''
  age.value = null
  cashier.value = null
  held.value = false
}

const hoursLeft = (iso: string) => (new Date(iso).getTime() - Date.now()) / 3_600_000

async function discard(id: string): Promise<void> {
  await posApi.removeDraft(id)
  rows.value = rows.value.filter((r) => r.id !== id)
  if (meta.value) meta.value = { ...meta.value, total: meta.value.total - 1, all: meta.value.all - 1 }
  emit('changed')
}
</script>

<template>
  <AppDialog v-model:open="open" :title="t('pos.drafts.title')" size="lg">
    <div class="flex flex-col gap-3">
      <p class="text-xs text-muted">{{ t('pos.drafts.removed_hint') }}</p>
      <div class="flex flex-wrap gap-2">
        <div class="relative min-w-56 flex-1">
          <Search class="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <input
            v-model="q"
            type="search"
            class="h-9 w-full rounded-lg border border-line bg-surface ps-8 pe-2 text-sm"
            :placeholder="t('pos.drafts.search')"
            :aria-label="t('pos.drafts.search')"
          />
        </div>
        <select v-model="cashier" class="h-9 rounded-lg border border-line bg-surface px-2 text-sm" :aria-label="t('pos.drafts.cashier')">
          <option :value="null">{{ t('pos.drafts.all_cashiers') }}</option>
          <option value="mine">{{ t('pos.drafts.mine') }}</option>
          <option v-for="c in meta?.cashiers ?? []" :key="c.id" :value="c.id">{{ c.name }} ({{ c.count }})</option>
        </select>
        <select v-model="sort" class="h-9 rounded-lg border border-line bg-surface px-2 text-sm" :aria-label="t('pos.drafts.sort')">
          <option v-for="s in ['newest', 'oldest', 'total', 'items'] as const" :key="s" :value="s">
            {{ t(`pos.drafts.sorts.${s}`) }}
          </option>
        </select>
      </div>
      <div class="flex flex-wrap items-center gap-1.5">
        <button
          v-for="a in ages"
          :key="a.key ?? 'all'"
          type="button"
          class="rounded-full border px-2.5 py-1 text-xs"
          :class="age === a.key ? 'border-primary bg-primary text-white' : 'border-line text-ink-soft hover:border-line-strong'"
          :aria-pressed="age === a.key"
          @click="age = a.key"
        >
          {{ a.label }} <span class="font-semibold tabular-nums">{{ a.n ?? '' }}</span>
        </button>
        <button
          type="button"
          class="flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs"
          :class="held ? 'border-primary bg-primary text-white' : 'border-line text-ink-soft hover:border-line-strong'"
          :aria-pressed="held"
          @click="held = !held"
        >
          <Lock class="size-3" />{{ t('pos.drafts.holding') }}
        </button>
        <button v-if="filtered" type="button" class="ms-auto text-xs text-primary hover:underline" @click="reset">
          {{ t('pos.drafts.reset') }}
        </button>
      </div>

      <p v-if="!rows.length && !loading" class="py-8 text-center text-sm text-muted">
        {{ filtered ? t('common.no_results') : t('pos.drafts.none') }}
      </p>
      <ul
        v-else
        class="max-h-[55vh] divide-y divide-line overflow-y-auto rounded-lg border border-line"
        :class="loading ? 'opacity-70' : ''"
      >
        <li v-for="d in rows" :key="d.id" class="flex items-center gap-3 px-3 py-2.5">
          <div class="min-w-0 flex-1">
            <p class="flex items-center gap-2 truncate text-sm font-medium text-ink">
              {{ d.label || t('pos.drafts.no_client') }}
              <span v-if="d.mobile" class="text-xs font-normal text-muted" dir="ltr">{{ format.phone(d.mobile) }}</span>
              <span v-if="d.held" class="inline-flex items-center gap-0.5 rounded bg-success-soft px-1 text-[10px] font-medium text-success"
                ><Lock class="size-2.5" />{{ t('pos.drafts.held_n', { n: d.held }, d.held) }}</span
              >
            </p>
            <p v-if="d.summary.length" class="truncate text-xs text-ink-soft">
              {{ d.summary.join(' · ') }}<template v-if="d.items > d.summary.length"> · +{{ d.items - d.summary.length }}</template>
            </p>
            <p class="text-xs text-muted">
              {{ t('pos.drafts.items', { n: d.items }, d.items) }} · {{ format.money(d.total) }} · {{ d.user?.name ?? '' }} ·
              {{ format.relative(d.updated_at) }}
              <span v-if="d.expires_at" :class="hoursLeft(d.expires_at) <= 2 ? 'font-medium text-warning' : ''">
                · {{ t('pos.drafts.removed_in', { time: format.relative(d.expires_at) }) }}</span
              >
            </p>
          </div>
          <AppButton size="sm" variant="primary" @click="emit('resume', d.id)">{{ t('pos.drafts.resume') }}</AppButton>
          <AppButton size="sm" variant="ghost" :icon="Trash2" :aria-label="t('pos.drafts.discard')" @click="discard(d.id)" />
        </li>
      </ul>
      <div v-if="meta && meta.total" class="flex items-center justify-between text-xs text-muted">
        <span>{{ t('pos.drafts.showing', { shown: rows.length, total: meta.total }) }}</span>
        <AppButton v-if="meta.current_page < meta.last_page" size="sm" :loading="loading" @click="load(meta.current_page + 1)">{{
          t('pos.drafts.more')
        }}</AppButton>
      </div>
    </div>
  </AppDialog>
</template>
