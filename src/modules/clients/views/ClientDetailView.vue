<script setup lang="ts">
import { Mail, MessageCircle, Pencil, Phone, Trash2, TriangleAlert } from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { errorMessage } from '@/app/http'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { clientsApi } from '@/modules/clients/api'
import type { Client } from '@/types/api'

const props = defineProps<{ id: string }>()

const { t, locale } = useI18n()
const router = useRouter()
const session = useSession()
const toast = useToast()
const format = useFormat()

const client = ref<Client | null>(null)
const deleting = ref(false)

const name = computed(() => (client.value ? (locale.value === 'ar' && client.value.full_name_ar) || client.value.full_name : ''))
const contactClass =
  'inline-flex h-8 items-center justify-center gap-2 rounded-lg border border-line bg-surface text-sm hover:bg-surface-muted'
const whatsappLink = computed(() => (client.value ? `https://wa.me/${client.value.mobile.replace('+', '')}` : '#'))

onMounted(async () => {
  client.value = await clientsApi.get(props.id)
})

async function remove(): Promise<void> {
  if (!client.value || !window.confirm(t('clients.confirm_delete', { name: name.value }))) return
  deleting.value = true
  try {
    await clientsApi.remove(client.value.id)
    toast.success(t('clients.deleted'))
    await router.push({ name: 'clients' })
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <div v-if="!client" class="grid h-64 place-items-center"><AppSpinner class="size-6 text-muted" /></div>
  <div v-else>
    <PageHeader :title="name" :subtitle="client.code">
      <template #actions>
        <AppButton v-if="session.can('clients.delete')" variant="ghost" :icon="Trash2" :loading="deleting" @click="remove">{{
          t('common.delete')
        }}</AppButton>
        <AppButton
          v-if="session.can('clients.update')"
          variant="primary"
          :icon="Pencil"
          :to="{ name: 'clients.edit', params: { id: client.id } }"
          >{{ t('common.edit') }}</AppButton
        >
      </template>
    </PageHeader>

    <div class="grid gap-6 xl:grid-cols-3">
      <div class="space-y-6">
        <AppCard>
          <div class="flex items-center gap-4">
            <span class="grid size-14 place-items-center rounded-full bg-brand-soft text-lg font-semibold text-brand">{{
              name.slice(0, 1)
            }}</span>
            <div>
              <p class="font-semibold">{{ name }}</p>
              <p class="text-sm text-muted" :dir="locale === 'ar' ? 'ltr' : 'rtl'">
                {{ locale === 'ar' ? client.full_name : client.full_name_ar }}
              </p>
              <AppBadge class="mt-1" :tone="client.is_active ? 'success' : 'neutral'">{{
                client.is_active ? t('common.active') : t('common.inactive')
              }}</AppBadge>
            </div>
          </div>
          <div class="mt-5 grid grid-cols-3 gap-2">
            <a :href="`tel:${client.mobile}`" :class="contactClass"><Phone class="size-4" />{{ t('clients.call') }}</a>
            <a :href="whatsappLink" target="_blank" rel="noopener" :class="contactClass"><MessageCircle class="size-4" />WhatsApp</a>
            <a v-if="client.email" :href="`mailto:${client.email}`" :class="contactClass"
              ><Mail class="size-4" />{{ t('clients.email') }}</a
            >
          </div>
        </AppCard>

        <div v-if="client.allergies" class="flex gap-3 rounded-(--radius-card) bg-danger-soft p-4 text-sm text-danger">
          <TriangleAlert class="mt-0.5 size-4 shrink-0" />
          <div>
            <p class="font-semibold">{{ t('clients.allergies') }}</p>
            <p class="mt-1">{{ client.allergies }}</p>
          </div>
        </div>
      </div>

      <div class="space-y-6 xl:col-span-2">
        <AppCard :title="t('clients.personal_details')">
          <dl class="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
            <div>
              <dt class="text-muted">{{ t('clients.mobile') }}</dt>
              <dd class="mt-1" dir="ltr">{{ format.phone(client.mobile) }}</dd>
            </div>
            <div>
              <dt class="text-muted">{{ t('clients.email') }}</dt>
              <dd class="mt-1" dir="ltr">{{ client.email ?? '—' }}</dd>
            </div>
            <div>
              <dt class="text-muted">{{ t('clients.gender') }}</dt>
              <dd class="mt-1">{{ client.gender ? t(`clients.${client.gender}`) : '—' }}</dd>
            </div>
            <div>
              <dt class="text-muted">{{ t('clients.birth_date') }}</dt>
              <dd class="mt-1">
                {{ format.date(client.birth_date) }}
                <span v-if="client.birth_date" class="text-muted">· {{ format.hijri(client.birth_date) }}</span>
              </dd>
            </div>
            <div>
              <dt class="text-muted">{{ t('clients.preferred_branch') }}</dt>
              <dd class="mt-1">
                {{ client.preferred_branch ? (locale === 'ar' ? client.preferred_branch.name_ar : client.preferred_branch.name_en) : '—' }}
              </dd>
            </div>
            <div>
              <dt class="text-muted">{{ t('clients.last_visit') }}</dt>
              <dd class="mt-1">{{ format.date(client.last_visit_at) }}</dd>
            </div>
            <div>
              <dt class="text-muted">{{ t('clients.marketing_consent') }}</dt>
              <dd class="mt-1 flex flex-wrap gap-1.5">
                <AppBadge v-for="(on, channel) in client.marketing_consent" :key="channel" :tone="on ? 'success' : 'neutral'">{{
                  channel === 'email' ? t('clients.email') : channel === 'sms' ? 'SMS' : 'WhatsApp'
                }}</AppBadge>
              </dd>
            </div>
            <div>
              <dt class="text-muted">{{ t('clients.client_since') }}</dt>
              <dd class="mt-1">{{ format.date(client.created_at) }}</dd>
            </div>
          </dl>
        </AppCard>

        <AppCard :title="t('clients.notes')">
          <p class="text-sm whitespace-pre-line">{{ client.notes || t('clients.no_notes') }}</p>
        </AppCard>

        <AppCard :title="t('clients.visit_history')">
          <p class="text-sm text-muted">{{ t('clients.history_soon') }}</p>
        </AppCard>
      </div>
    </div>
  </div>
</template>
