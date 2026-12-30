<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppTextarea from '@/components/ui/AppTextarea.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { myLifecycleApi } from '../api'
import type { ChecklistItem, Disciplinary } from '../types'
import { errorMessage, today, usePeople, validationErrors } from '../util'

/** On the employee's home: their own joining/leaving tasks, penalties to acknowledge, and resigning. */
const { t, local } = usePeople()
const format = useFormat()
const toast = useToast()

const tasks = ref<ChecklistItem[]>([])
const penalties = ref<Disciplinary[]>([])
const resignation = ref<Awaited<ReturnType<typeof myLifecycleApi.resignation>> | null>(null)
const resignOpen = ref(false)
const busy = ref(false)
const errors = ref<Record<string, string>>({})
const comment = reactive<Record<string, string>>({})
const form = reactive({ last_day: '', reason: '' })

async function load(): Promise<void> {
  const [lists, mine, current] = await Promise.all([myLifecycleApi.tasks(), myLifecycleApi.penalties(), myLifecycleApi.resignation()])
  tasks.value = lists.flatMap((l) => l.mine)
  penalties.value = mine.filter((p) => p.status === 'issued')
  resignation.value = current
}
onMounted(load)

async function tick(item: ChecklistItem): Promise<void> {
  await myLifecycleApi.completeTask(item.id, !item.done_at)
  await load()
}

async function acknowledge(p: Disciplinary): Promise<void> {
  await myLifecycleApi.acknowledgePenalty(p.id, comment[p.id] ?? '')
  await load()
}

function openResign(): void {
  const days = resignation.value?.notice_days ?? 0
  form.last_day = new Date(Date.parse(today()) + days * 86400000).toISOString().slice(0, 10)
  form.reason = ''
  errors.value = {}
  resignOpen.value = true
}

async function resign(): Promise<void> {
  busy.value = true
  errors.value = {}
  try {
    await myLifecycleApi.resign({ ...form })
    resignOpen.value = false
    toast.success(t('hr.me.resignation_sent'))
    await load()
  } catch (error) {
    errors.value = validationErrors(error)
    toast.error(errorMessage(error))
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AppCard v-if="penalties.length" class="border border-danger/40" :title="t('hr.me.penalty_notice')">
    <div v-for="p in penalties" :key="p.id" class="mb-4 text-sm last:mb-0">
      <p class="font-medium">{{ t(`hr.discipline.actions.${p.action}`) }} · {{ p.violation }}</p>
      <p class="text-xs text-muted">
        <bdi dir="ltr">{{ p.code }}</bdi> · <bdi>{{ format.date(p.issued_on) }}</bdi><template v-if="p.amount">
          · {{ format.money(p.amount) }}</template
        >
      </p>
      <AppInput v-model="comment[p.id]" class="mt-2" :placeholder="t('hr.me.penalty_comment')" />
      <AppButton class="mt-2" size="sm" variant="primary" @click="acknowledge(p)">{{ t('hr.me.acknowledge_receipt') }}</AppButton>
    </div>
  </AppCard>

  <AppCard v-if="tasks.length" :title="t('hr.me.my_tasks')">
    <ul class="space-y-2 text-sm">
      <li v-for="item in tasks" :key="item.id" class="flex items-start gap-2">
        <input
          type="checkbox"
          class="mt-0.5 size-4 accent-primary"
          :checked="!!item.done_at"
          :aria-label="local(item.title_en, item.title_ar)"
          @change="tick(item)"
        />
        <span :class="item.done_at ? 'text-muted line-through' : ''">
          {{ local(item.title_en, item.title_ar) }}
          <span v-if="item.due_on" class="block text-xs text-muted">{{ t('hr.checklist.due', { date: format.date(item.due_on) }) }}</span>
        </span>
      </li>
    </ul>
  </AppCard>

  <AppCard :title="t('hr.me.resignation')">
    <template v-if="resignation?.data">
      <p class="text-sm">{{ t('hr.me.leaving_on', { date: format.date(resignation.data.last_day) }) }}</p>
      <p class="mt-1 text-xs text-muted">
        {{ t(`hr.reasons.${resignation.data.reason}`) }} · {{ t(`hr.status.${resignation.data.status}`) }}
      </p>
      <AppButton v-if="resignation.data.status !== 'paid'" class="mt-3" size="sm" :to="{ name: 'me.exit-interview' }">{{
        t('hr.exit.fill_in')
      }}</AppButton>
    </template>
    <template v-else>
      <p class="text-sm text-muted">
        {{
          resignation?.notice_days
            ? t('hr.me.resign_notice', { n: resignation.notice_days })
            : t('hr.me.resign_fixed', { date: format.date(resignation?.contract_ends_on) })
        }}
      </p>
      <AppButton class="mt-3" size="sm" variant="ghost" @click="openResign">{{ t('hr.me.resign') }}</AppButton>
    </template>
  </AppCard>

  <AppDialog v-model:open="resignOpen" :title="t('hr.me.resign')">
    <p class="mb-4 text-sm text-muted">{{ t('hr.me.resign_explained') }}</p>
    <div class="grid gap-4">
      <AppInput v-model="form.last_day" type="date" :label="t('hr.eos.last_day')" :error="errors.last_day" />
      <AppTextarea v-model="form.reason" :label="t('hr.reason')" :rows="3" />
    </div>
    <template #footer>
      <AppButton @click="resignOpen = false">{{ t('common.cancel') }}</AppButton>
      <AppButton variant="danger" :loading="busy" @click="resign">{{ t('hr.me.send_resignation') }}</AppButton>
    </template>
  </AppDialog>
</template>
