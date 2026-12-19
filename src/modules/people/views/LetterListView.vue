<script setup lang="ts">
import { ask } from '@/composables/useAsk'
import { Plus, Printer } from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import type { Column } from '@/components/ui/ListTable.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { hrApi } from '../api'
import DataTable from '../components/DataTable.vue'
import LetterDialog from '../components/LetterDialog.vue'
import PeopleTabs from '../components/PeopleTabs.vue'
import StatusBadge from '../components/StatusBadge.vue'
import type { Letter } from '../types'
import { errorMessage, usePeople } from '../util'

const { t, name, options } = usePeople()
const format = useFormat()
const toast = useToast()
const session = useSession()
const letters = ref<Letter[]>([])
const status = ref<string | null>('pending')
const loading = ref(true)
const open = ref(false)

const columns = computed<Column[]>(() => [
  { key: 'code', label: t('hr.number'), class: 'w-28' },
  { key: 'employee', label: t('hr.employee') },
  { key: 'type', label: t('hr.letter_type') },
  { key: 'addressed_to', label: t('hr.addressed_to'), class: 'hidden md:table-cell' },
  { key: 'created_at', label: t('hr.requested_on'), class: 'hidden lg:table-cell' },
  { key: 'status', label: t('common.status') },
  { key: 'actions', label: '', align: 'end' },
])

async function load(): Promise<void> {
  loading.value = true
  letters.value = (await hrApi.letters({ status: status.value || undefined, per_page: 100 })).data
  loading.value = false
}
onMounted(load)

async function decide(letter: Letter, decision: 'issued' | 'rejected'): Promise<void> {
  let note: string | undefined
  if (decision === 'rejected') {
    const answer = await ask.note(t('hr.reject_reason'))
    if (answer === null) return
    note = answer || undefined
  }
  try {
    await hrApi.decideLetter(letter.id, decision, note)
    await load()
  } catch (error) {
    toast.error(errorMessage(error))
  }
}
</script>

<template>
  <div>
    <PageHeader :title="t('hr.tabs.letters')" :subtitle="t('hr.letters_hint')">
      <template #actions>
        <AppButton v-if="session.can('hr.manage')" variant="primary" :icon="Plus" @click="open = true">{{
          t('hr.issue_letter')
        }}</AppButton>
      </template>
    </PageHeader>
    <PeopleTabs />
    <AppCard :padded="false">
      <div class="border-b border-line p-4">
        <AppSelect
          v-model="status"
          class="max-w-xs"
          :options="options('hr.status', ['pending', 'issued', 'rejected'])"
          :placeholder="t('hr.all')"
          @change="load"
        />
      </div>
      <DataTable :rows="letters" :columns="columns" :loading="loading" :empty-text="t('hr.no_letters')">
        <template #cell-code="{ row }"
          ><span class="font-mono text-xs text-muted">{{ row.code }}</span></template
        >
        <template #cell-employee="{ row }">{{ name(row.employee) }}</template>
        <template #cell-type="{ row }">{{ t(`hr.letter_types.${row.type}`) }}</template>
        <template #cell-addressed_to="{ row }">{{ row.addressed_to || t('hr.to_whom') }}</template>
        <template #cell-created_at="{ row }">{{ format.date(row.created_at) }}</template>
        <template #cell-status="{ row }"><StatusBadge :status="row.status" /></template>
        <template #cell-actions="{ row }">
          <span class="inline-flex gap-1">
            <template v-if="row.status === 'pending' && session.can('hr.manage')">
              <AppButton size="sm" variant="primary" @click="decide(row, 'issued')">{{ t('hr.issue') }}</AppButton>
              <AppButton size="sm" variant="ghost" @click="decide(row, 'rejected')">{{ t('hr.reject') }}</AppButton>
            </template>
            <AppButton
              v-if="row.status === 'issued'"
              size="sm"
              variant="ghost"
              :icon="Printer"
              :to="{ name: 'print.letter', params: { id: row.id } }"
              >{{ t('hr.print') }}</AppButton
            >
          </span>
        </template>
      </DataTable>
    </AppCard>
    <LetterDialog v-model:open="open" @saved="load" />
  </div>
</template>
