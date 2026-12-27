<script setup lang="ts">
import { today } from '@/modules/accounting/shared'
import { Check, ExternalLink } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { RECORD_ROUTES, chatterApi, openChatter, type MyActivity } from './api'

/** Activities to do: overdue, today and planned, across every record. */
const { t } = useI18n()
const router = useRouter()
const format = useFormat()
const toast = useToast()
const session = useSession()

const scope = ref<'mine' | 'created' | 'all'>('mine')
const when = ref<'overdue' | 'today' | 'planned' | 'all'>('all')
const rows = ref<MyActivity[]>([])
const counts = ref({ overdue: 0, today: 0, planned: 0 })
const finishing = ref<string | null>(null)
const feedback = ref('')
const loading = ref(false)

const scopes = computed(() => (['mine', 'created', 'all'] as const).filter((s) => s !== 'all' || session.user?.is_owner))

async function load(): Promise<void> {
  loading.value = true
  try {
    const res = await chatterApi.activities({ scope: scope.value, when: when.value })
    rows.value = res.data
    counts.value = res.counts
  } finally {
    loading.value = false
  }
}

watch([scope, when], load, { immediate: true })

function tone(dueOn: string): string {
  const now = today()
  return dueOn < now ? 'text-danger' : dueOn === now ? 'text-warning' : 'text-success'
}

async function open(a: MyActivity): Promise<void> {
  const name = RECORD_ROUTES[a.record.type]
  if (name) await router.push({ name, params: { id: a.record.id }, hash: '#chatter' })
  else openChatter(a.record.type, a.record.id, `${a.record.label} ${a.record.name}`)
}

async function done(a: MyActivity): Promise<void> {
  await chatterApi.done(a.id, feedback.value)
  finishing.value = null
  feedback.value = ''
  toast.success(t('chatter.done_toast'))
  await load()
}
</script>

<template>
  <div class="mx-auto max-w-5xl">
    <PageHeader :title="t('chatter.my_activities')" :subtitle="t('chatter.activities_subtitle')" />

    <div class="mb-4 flex flex-wrap items-center gap-2">
      <div class="flex gap-1 rounded-lg border border-line bg-surface p-1">
        <button
          v-for="s in scopes"
          :key="s"
          type="button"
          class="rounded-md px-3 py-1.5 text-sm"
          :class="scope === s ? 'bg-ink text-white' : 'text-ink-soft hover:bg-surface-muted'"
          @click="scope = s"
        >
          {{ t(`chatter.scopes.${s}`) }}
        </button>
      </div>
      <div class="flex flex-wrap gap-1">
        <button
          v-for="w in ['all', 'overdue', 'today', 'planned'] as const"
          :key="w"
          type="button"
          class="rounded-full border px-3 py-1 text-sm"
          :class="when === w ? 'border-ink bg-ink text-white' : 'border-line text-ink-soft hover:bg-surface'"
          @click="when = w"
        >
          {{ t(`chatter.when.${w}`) }}
          <span v-if="w !== 'all'" class="ms-1 opacity-70">{{ counts[w] }}</span>
        </button>
      </div>
    </div>

    <div class="overflow-hidden rounded-(--radius-card) border border-line bg-surface">
      <p v-if="!rows.length" class="px-4 py-10 text-center text-sm text-muted">
        {{ loading ? t('common.loading') : t('chatter.no_activities') }}
      </p>
      <ul v-else class="divide-y divide-line">
        <li v-for="a in rows" :key="a.id" class="px-4 py-3">
          <div class="flex flex-wrap items-start gap-3">
            <div class="w-28 shrink-0 text-sm font-medium" :class="tone(a.due_on)">{{ format.date(a.due_on) }}</div>
            <div class="min-w-0 flex-1">
              <p class="text-sm">
                <span class="text-muted">{{ t(`chatter.types.${a.type}`) }} · </span><span class="font-medium">{{ a.summary }}</span>
              </p>
              <button type="button" class="inline-flex items-center gap-1 text-xs text-info hover:underline" @click="open(a)">
                {{ a.record.label }} {{ a.record.name }} <ExternalLink class="size-3" />
              </button>
              <p class="text-xs text-muted">
                {{ t('chatter.for_person', { name: a.assignee.name })
                }}<template v-if="a.creator"> · {{ t('chatter.by_person', { name: a.creator }) }}</template>
              </p>
              <p v-if="a.note" class="mt-1 text-sm whitespace-pre-line text-ink-soft">{{ a.note }}</p>
            </div>
            <AppButton size="sm" :icon="Check" @click="finishing = finishing === a.id ? null : a.id">{{
              t('chatter.mark_done')
            }}</AppButton>
          </div>
          <div v-if="finishing === a.id" class="mt-2 flex flex-wrap gap-2 sm:ps-31">
            <input
              v-model="feedback"
              maxlength="2000"
              :placeholder="t('chatter.feedback_placeholder')"
              class="h-9 min-w-0 flex-1 rounded-lg border border-line px-3 text-sm focus:border-primary focus:outline-none"
              @keydown.enter.prevent="done(a)"
            />
            <AppButton size="sm" variant="primary" @click="done(a)">{{ t('chatter.done') }}</AppButton>
          </div>
        </li>
      </ul>
    </div>
  </div>
</template>
