<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import { useToast } from '@/composables/useToast'
import { bookingsApi } from '@/modules/bookings/api'
import ClientPicker from '@/modules/bookings/components/ClientPicker.vue'
import type { NewClient, PickedClient } from '@/modules/bookings/types'
import { clientsApi } from '@/modules/clients/api'
import type { DeskVisit } from '@/types/api'

/** Gives a visit to another client: one already on file, or a new one made on the spot. */
const open = defineModel<boolean>('open', { required: true })

const props = defineProps<{ visit: DeskVisit | null }>()

const emit = defineEmits<{ changed: []; failed: [error: unknown] }>()

const { t } = useI18n()
const toast = useToast()

const picked = ref<PickedClient | null>(null)
const created = ref<NewClient | null>(null)
const saving = ref(false)

watch(open, (now) => {
  if (now) {
    picked.value = null
    created.value = null
  }
})

async function save(): Promise<void> {
  if (!props.visit) return
  saving.value = true
  try {
    let id = picked.value?.id ?? null
    if (!id && created.value?.first_name && created.value.mobile) {
      id = (await clientsApi.create({ ...created.value })).id
    }
    if (!id) return
    await bookingsApi.changeClient(props.visit.id, id)
    toast.success(t('desk.client_changed'))
    open.value = false
    emit('changed')
  } catch (e) {
    emit('failed', e)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AppDialog v-model:open="open" :title="t('desk.change_client')">
    <p class="mb-3 text-sm text-muted">{{ t('desk.change_client_hint') }}</p>
    <ClientPicker v-model:client="picked" v-model:new-client="created" />
    <template #footer>
      <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
      <AppButton variant="primary" :loading="saving" :disabled="!picked && !(created?.first_name && created?.mobile)" @click="save">{{
        t('common.save')
      }}</AppButton>
    </template>
  </AppDialog>
</template>
