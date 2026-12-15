<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import { useFormat } from '@/composables/useFormat'
import { useSession } from '@/modules/auth/session'
import { clientsApi, type ClientVisit, type ClientVisits } from '@/modules/clients/api'

/** What the client came for, newest first, with what they spent and their favourite services. */
const props = defineProps<{ clientId: string }>()
const { t, locale } = useI18n()
const format = useFormat()
const session = useSession()

const summary = ref<ClientVisits['summary'] | null>(null)
const visits = ref<ClientVisit[]>([])
const page = ref(1)
const more = ref(false)
const loading = ref(false)

const local = (en: string, ar: string | null | undefined) => (locale.value === 'ar' && ar) || en

async function load(): Promise<void> {
  loading.value = true
  try {
    const result = await clientsApi.visits(props.clientId, page.value)
    summary.value = result.summary
    visits.value = [...visits.value, ...result.data]
    more.value = result.has_more
  } finally {
    loading.value = false
  }
}
onMounted(load)

function next(): void {
  page.value++
  void load()
}
</script>

<template>
  <AppCard :title="t('clients.visit_history')" :padded="false">
    <div v-if="!summary" class="grid place-items-center py-10"><AppSpinner class="text-muted" /></div>
    <template v-else>
      <p v-if="!summary.visits" class="p-5 text-sm text-muted">{{ t('clients.no_visits') }}</p>
      <template v-else>
        <dl class="grid grid-cols-2 gap-4 border-b border-line p-5 text-sm sm:grid-cols-4">
          <div>
            <dt class="text-muted">{{ t('clients.visits') }}</dt>
            <dd class="mt-1 text-lg font-semibold tabular-nums">{{ summary.visits }}</dd>
          </div>
          <div>
            <dt class="text-muted">{{ t('clients.spent') }}</dt>
            <dd class="mt-1 text-lg font-semibold tabular-nums">{{ format.money(summary.spent) }}</dd>
          </div>
          <div>
            <dt class="text-muted">{{ t('clients.first_visit') }}</dt>
            <dd class="mt-1">{{ format.date(summary.first) }}</dd>
          </div>
          <div>
            <dt class="text-muted">{{ t('clients.favourites') }}</dt>
            <dd class="mt-1">
              <span v-for="f in summary.favourites" :key="f.name_en" class="block truncate"
                >{{ local(f.name_en, f.name_ar) }} <span class="text-muted">× {{ f.times }}</span></span
              >
            </dd>
          </div>
        </dl>
        <ul class="divide-y divide-line">
          <li v-for="v in visits" :key="v.id" class="flex items-start justify-between gap-4 px-5 py-3 text-sm">
            <div class="min-w-0">
              <p class="font-medium">
                {{ format.date(v.issued_at) }}
                <span class="font-normal text-muted"> · {{ v.branch ? local(v.branch.name_en, v.branch.name_ar) : '' }}</span>
              </p>
              <p class="mt-0.5 text-muted">
                <template v-for="(item, i) in v.items" :key="i"
                  ><template v-if="i">, </template>{{ local(item.name_en, item.name_ar)
                  }}<template v-if="Number(item.quantity) > 1"> × {{ Number(item.quantity) }}</template
                  ><template v-if="item.staff"> ({{ local(item.staff.name_en, item.staff.name_ar) }})</template></template
                >
              </p>
            </div>
            <div class="shrink-0 text-end">
              <p class="font-medium tabular-nums" :class="v.type === 'credit_note' ? 'text-danger' : ''">{{ format.money(v.total) }}</p>
              <RouterLink
                v-if="session.can('sales.view')"
                :to="{ name: 'invoice', params: { id: v.id } }"
                class="text-xs text-muted hover:text-ink hover:underline"
                dir="ltr"
                >{{ v.code }}</RouterLink
              >
              <span v-else class="text-xs text-muted" dir="ltr">{{ v.code }}</span>
            </div>
          </li>
        </ul>
        <div v-if="more" class="border-t border-line p-3 text-center">
          <AppButton size="sm" variant="ghost" :loading="loading" @click="next">{{ t('clients.more_visits') }}</AppButton>
        </div>
      </template>
    </template>
  </AppCard>
</template>
