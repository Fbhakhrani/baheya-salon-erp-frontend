<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { accountingApi, type JournalParty, type PartyType } from '../api'
import { useBooks } from '../shared'

/**
 * Chooses the client, supplier, employee or staff member a journal line is for: type to search
 * by name, code or mobile, then pick one.
 */
const model = defineModel<string>({ default: '' })
const props = defineProps<{ type: PartyType; invalid?: boolean }>()
const { t } = useI18n()
const { local } = useBooks()

const query = ref('')
const options = ref<JournalParty[]>([])
const open = ref(false)
const chosen = ref<JournalParty | null>(null)
let timer: ReturnType<typeof setTimeout> | undefined

async function search(): Promise<void> {
  options.value = await accountingApi.journalParties(props.type, query.value).catch(() => [])
}
function typed(): void {
  open.value = true
  model.value = ''
  chosen.value = null
  clearTimeout(timer)
  timer = setTimeout(() => void search(), 250)
}
function focused(): void {
  open.value = true
  void search()
}
function closeSoon(): void {
  setTimeout(() => (open.value = false), 150)
}
function pick(p: JournalParty): void {
  chosen.value = p
  model.value = p.id
  query.value = local(p.name_en, p.name_ar)
  open.value = false
}
// A different kind of party: start again.
watch(
  () => props.type,
  () => {
    model.value = ''
    chosen.value = null
    query.value = ''
    options.value = []
  },
)
</script>

<template>
  <div class="relative">
    <input
      v-model="query"
      class="h-10 w-full rounded-lg border bg-surface px-3 text-sm"
      :class="invalid && !model ? 'border-danger' : 'border-line'"
      :placeholder="t(`accounting.journals.party_${type}`)"
      :aria-label="t(`accounting.journals.party_${type}`)"
      @input="typed"
      @focus="focused"
      @blur="closeSoon"
    />
    <ul
      v-if="open && options.length"
      class="absolute inset-x-0 top-full z-20 mt-1 max-h-60 overflow-y-auto rounded-lg border border-line bg-surface py-1 text-sm shadow-lg"
    >
      <li v-for="p in options" :key="p.id">
        <button type="button" class="block w-full px-3 py-2 text-start hover:bg-surface-muted" @mousedown.prevent="pick(p)">
          {{ local(p.name_en, p.name_ar) }}
          <span class="text-xs text-muted">{{ [p.code, p.mobile].filter(Boolean).join(' · ') }}</span>
        </button>
      </li>
    </ul>
  </div>
</template>
