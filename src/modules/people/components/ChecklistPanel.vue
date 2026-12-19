<script setup lang="ts">
import { ask } from '@/composables/useAsk'
import { Plus, Trash2 } from 'lucide-vue-next'
import { computed, reactive, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { lifecycleApi } from '../api'
import type { Checklist, ChecklistItem } from '../types'
import { errorMessage, today, usePeople } from '../util'

/** A joining or leaving checklist: tick tasks off, add one-off tasks. */
const props = defineProps<{ checklist: Checklist }>()
const emit = defineEmits<{ changed: [] }>()

const { t, local, options } = usePeople()
const format = useFormat()
const toast = useToast()
const session = useSession()
const canTick = computed(() => session.can('hr.checklists') || session.can('hr.manage'))
const adding = ref(false)
const item = reactive({ title_en: '', owner: 'hr', due_on: today() })

const items = computed(() => props.checklist.items ?? [])
const done = computed(() => items.value.filter((i) => i.done_at).length)
const overdue = (i: ChecklistItem) => !i.done_at && i.due_on !== null && i.due_on < today()

async function toggle(i: ChecklistItem): Promise<void> {
  try {
    const saved = await lifecycleApi.updateItem(i.id, { done: !i.done_at })
    Object.assign(i, saved)
    emit('changed')
  } catch (error) {
    toast.error(errorMessage(error))
  }
}

async function add(): Promise<void> {
  if (!item.title_en.trim()) return
  try {
    await lifecycleApi.addItem(props.checklist.id, { ...item, title_ar: item.title_en })
    item.title_en = ''
    adding.value = false
    emit('changed')
  } catch (error) {
    toast.error(errorMessage(error))
  }
}

async function remove(i: ChecklistItem): Promise<void> {
  if (!(await ask.confirm(t('hr.confirm_delete')))) return
  await lifecycleApi.deleteItem(i.id)
  emit('changed')
}
</script>

<template>
  <div>
    <div class="mb-3 flex items-center gap-3">
      <div class="h-2 flex-1 rounded-full bg-surface-muted">
        <div class="h-2 rounded-full bg-success transition-all" :style="{ width: `${items.length ? (done / items.length) * 100 : 0}%` }" />
      </div>
      <span class="text-xs whitespace-nowrap text-muted tabular-nums">{{ t('hr.checklist.progress', { done, total: items.length }) }}</span>
    </div>
    <ul class="divide-y divide-line">
      <li v-for="i in items" :key="i.id" class="flex items-start gap-3 py-2.5">
        <input
          type="checkbox"
          class="mt-0.5 size-4 shrink-0 accent-primary"
          :checked="!!i.done_at"
          :disabled="!canTick"
          :aria-label="local(i.title_en, i.title_ar)"
          @change="toggle(i)"
        />
        <div class="min-w-0 flex-1 text-sm">
          <p :class="i.done_at ? 'text-muted line-through' : 'text-ink'">{{ local(i.title_en, i.title_ar) }}</p>
          <p class="text-xs text-muted">
            {{ t(`hr.checklist.owners.${i.owner}`) }}
            <template v-if="i.due_on">
              ·
              <span :class="overdue(i) ? 'font-medium text-danger' : ''">{{ t('hr.checklist.due', { date: format.date(i.due_on) }) }}</span>
            </template>
            <template v-if="i.done_at">
              ·
              {{
                i.done_by
                  ? t('hr.checklist.done_by', { name: i.done_by.name, date: format.date(i.done_at) })
                  : t('hr.checklist.done_on', { date: format.date(i.done_at) })
              }}</template
            >
          </p>
        </div>
        <AppButton
          v-if="session.can('hr.manage')"
          size="sm"
          variant="ghost"
          :icon="Trash2"
          :aria-label="t('common.delete')"
          @click="remove(i)"
        />
      </li>
    </ul>
    <div v-if="session.can('hr.manage')" class="mt-3">
      <div v-if="adding" class="grid gap-3 sm:grid-cols-[1fr_10rem_10rem_auto] sm:items-end">
        <AppInput v-model="item.title_en" :label="t('hr.checklist.task')" />
        <AppSelect
          v-model="item.owner"
          :label="t('hr.checklist.owner')"
          :options="options('hr.checklist.owners', ['hr', 'it', 'finance', 'manager', 'admin', 'employee'])"
        />
        <AppInput v-model="item.due_on" type="date" :label="t('hr.checklist.due_label')" />
        <AppButton variant="primary" @click="add">{{ t('hr.add') }}</AppButton>
      </div>
      <AppButton v-else size="sm" variant="ghost" :icon="Plus" @click="adding = true">{{ t('hr.checklist.add_task') }}</AppButton>
    </div>
  </div>
</template>
