<script setup lang="ts">
import { ask } from '@/composables/useAsk'
import { Lock, Pencil, Plus, Search } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import AppTextarea from '@/components/ui/AppTextarea.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageLoader from '@/components/ui/PageLoader.vue'
import { errorMessage, validationErrors } from '@/app/http'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import AccountingTabs from '../components/AccountingTabs.vue'
import AccountSelect from '../components/AccountSelect.vue'
import { ACCOUNT_TYPES, accountingApi, type Account, type AccountType } from '../api'
import { fieldErrors, monthStart, today, useBooks } from '../shared'

/** The chart of accounts as a tree, with each account's balance today. */
const { t } = useI18n()
const toast = useToast()
const session = useSession()
const { local, amount } = useBooks()
const canManage = computed(() => session.can('accounting.manage'))

const accounts = ref<Account[] | null>(null)
const q = ref('')
const showHidden = ref(false)

async function load(): Promise<void> {
  try {
    accounts.value = await accountingApi.accounts()
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  }
}
onMounted(load)

/** Depth-first order under each type, so sub-accounts sit under their group. */
const tree = computed(() => {
  const list = accounts.value ?? []
  const byParent = new Map<string, Account[]>()
  for (const a of list) {
    const key = a.parent_id && list.some((p) => p.id === a.parent_id) ? a.parent_id : ''
    byParent.set(key, [...(byParent.get(key) ?? []), a])
  }
  const term = q.value.trim().toLowerCase()
  const matches = (a: Account) => !term || `${a.code} ${a.name_en} ${a.name_ar ?? ''}`.toLowerCase().includes(term)
  return ACCOUNT_TYPES.map((type) => {
    const rows: { account: Account; depth: number }[] = []
    const walk = (parent: string, depth: number) => {
      for (const a of (byParent.get(parent) ?? []).filter((x) => x.type === type)) {
        if ((showHidden.value || a.is_active) && matches(a)) rows.push({ account: a, depth: term ? 0 : depth })
        walk(a.id, depth + 1)
      }
    }
    walk('', 0)
    return { type, rows }
  }).filter((g) => g.rows.length)
})

// ---- Add / change ---------------------------------------------------------------------------
const open = ref(false)
const editing = ref<Account | null>(null)
const form = reactive<{
  code: string
  name_en: string
  name_ar: string
  type: AccountType
  parent_id: string | null
  is_group: boolean
  description: string
  is_active: boolean
}>({ code: '', name_en: '', name_ar: '', type: 'expense', parent_id: null, is_group: false, description: '', is_active: true })
const errors = ref<Record<string, string>>({})
const saving = ref(false)

function edit(account: Account | null, parent?: Account): void {
  editing.value = account
  errors.value = {}
  Object.assign(form, {
    code: account?.code ?? '',
    name_en: account?.name_en ?? '',
    name_ar: account?.name_ar ?? '',
    type: account?.type ?? parent?.type ?? 'expense',
    parent_id: account?.parent_id ?? parent?.id ?? null,
    is_group: account?.is_group ?? false,
    description: account?.description ?? '',
    is_active: account?.is_active ?? true,
  })
  open.value = true
}

async function save(): Promise<void> {
  saving.value = true
  errors.value = {}
  const data = { ...form, name_ar: form.name_ar || null, description: form.description || null }
  try {
    if (editing.value) await accountingApi.updateAccount(editing.value.id, data)
    else await accountingApi.createAccount(data)
    toast.success(t('accounting.saved'))
    open.value = false
    await load()
  } catch (error) {
    const fields = fieldErrors(error, validationErrors)
    if (fields) errors.value = fields
    else toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    saving.value = false
  }
}

async function remove(): Promise<void> {
  if (!editing.value || !(await ask.confirm(t('accounting.accounts.delete_confirm', { name: editing.value.name_en })))) return
  try {
    await accountingApi.deleteAccount(editing.value.id)
    open.value = false
    await load()
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  }
}

const typeOptions = computed(() => ACCOUNT_TYPES.map((v) => ({ value: v, label: t(`accounting.types.${v}`) })))
const ledgerLink = (a: Account) => ({
  name: 'accounting.reports',
  query: { report: 'ledger', account_id: a.id, from: monthStart(), to: today() },
})
</script>

<template>
  <div>
    <PageHeader :title="t('nav.accounting')">
      <template v-if="canManage" #actions>
        <AppButton variant="primary" :icon="Plus" @click="edit(null)">{{ t('accounting.accounts.new') }}</AppButton>
      </template>
    </PageHeader>
    <AccountingTabs />

    <div class="mb-4 flex flex-wrap items-center gap-3">
      <label class="relative" style="min-width: 16rem">
        <Search class="pointer-events-none absolute start-3 top-3 size-4 text-subtle" />
        <input
          v-model="q"
          type="search"
          class="h-10 w-full rounded-lg border border-line bg-surface ps-9 pe-3 text-sm"
          :placeholder="t('accounting.accounts.search')"
        />
      </label>
      <AppCheckbox v-model="showHidden" :label="t('accounting.accounts.show_hidden')" />
    </div>

    <PageLoader v-if="!accounts" />
    <div v-else class="grid gap-4">
      <AppCard v-for="g in tree" :key="g.type" :padded="false" :title="t(`accounting.types.${g.type}`)">
        <table class="w-full text-sm">
          <tbody class="divide-y divide-line">
            <tr
              v-for="{ account: a, depth } in g.rows"
              :key="a.id"
              class="group hover:bg-surface-muted/60"
              :class="!a.is_active ? 'opacity-50' : ''"
            >
              <td class="w-28 px-4 py-2 font-mono text-xs text-ink-soft">{{ a.code }}</td>
              <td class="py-2 pe-4" :style="{ paddingInlineStart: `${depth * 1.25}rem` }">
                <span :class="a.is_group ? 'font-semibold' : ''">{{ local(a.name_en, a.name_ar) }}</span>
                <Lock v-if="a.key" class="ms-1.5 inline size-3 text-subtle" :title="t('accounting.accounts.system')" />
                <span v-if="!a.is_active" class="ms-2 text-xs text-muted">{{ t('accounting.accounts.hidden') }}</span>
              </td>
              <td class="px-4 py-2 text-end tabular-nums" :class="a.is_group ? 'text-muted' : ''">
                <RouterLink v-if="!a.is_group && a.used" :to="ledgerLink(a)" class="hover:underline">{{ amount(a.balance) }}</RouterLink>
                <span v-else-if="!a.is_group" class="text-subtle">—</span>
              </td>
              <td class="w-24 px-2 py-2 text-end whitespace-nowrap">
                <button
                  v-if="canManage && a.is_group"
                  type="button"
                  class="rounded p-1.5 text-muted opacity-0 group-hover:opacity-100 hover:bg-surface-muted hover:text-ink"
                  :title="t('accounting.accounts.add_under')"
                  @click="edit(null, a)"
                >
                  <Plus class="size-4" />
                </button>
                <button
                  v-if="canManage"
                  type="button"
                  class="rounded p-1.5 text-muted opacity-0 group-hover:opacity-100 hover:bg-surface-muted hover:text-ink"
                  :title="t('common.edit')"
                  @click="edit(a)"
                >
                  <Pencil class="size-4" />
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </AppCard>
      <p v-if="!tree.length" class="py-10 text-center text-sm text-ink-soft">{{ t('common.no_results') }}</p>
    </div>

    <AppDialog v-model:open="open" :title="editing ? t('accounting.accounts.edit') : t('accounting.accounts.new')">
      <form id="account-form" class="grid gap-4 sm:grid-cols-2" @submit.prevent="save">
        <AppInput v-model="form.code" :label="t('accounting.accounts.code')" :error="errors.code" required dir="ltr" />
        <AppSelect v-model="form.type" :options="typeOptions" :label="t('accounting.accounts.type')" :error="errors.type" />
        <AppInput v-model="form.name_en" :label="t('accounting.accounts.name_en')" :error="errors.name_en" required />
        <AppInput v-model="form.name_ar" :label="t('accounting.accounts.name_ar')" :error="errors.name_ar" dir="rtl" />
        <label class="grid gap-1.5 sm:col-span-2">
          <span class="text-sm font-medium text-ink-soft">{{ t('accounting.accounts.parent') }}</span>
          <AccountSelect
            v-model="form.parent_id"
            :accounts="(accounts ?? []).filter((a) => a.id !== editing?.id)"
            :types="[form.type]"
            groups
            :placeholder="t('accounting.accounts.top_level')"
            :invalid="!!errors.parent_id"
          />
          <span v-if="errors.parent_id" class="text-xs text-danger">{{ errors.parent_id }}</span>
        </label>
        <AppTextarea v-model="form.description" :label="t('accounting.accounts.description')" class="sm:col-span-2" />
        <div class="grid gap-2 sm:col-span-2">
          <AppCheckbox v-model="form.is_group" :label="t('accounting.accounts.is_group')" />
          <span v-if="errors.is_group" class="text-xs text-danger">{{ errors.is_group }}</span>
          <AppCheckbox v-model="form.is_active" :label="t('accounting.accounts.active')" />
        </div>
        <p v-if="editing?.key" class="text-xs text-muted sm:col-span-2">{{ t('accounting.accounts.system_hint') }}</p>
      </form>
      <template #footer>
        <AppButton v-if="editing && !editing.key && !editing.used" variant="danger" class="me-auto" @click="remove">{{
          t('common.delete')
        }}</AppButton>
        <AppButton @click="open = false">{{ t('common.cancel') }}</AppButton>
        <AppButton variant="primary" type="submit" form="account-form" :loading="saving">{{ t('common.save') }}</AppButton>
      </template>
    </AppDialog>
  </div>
</template>
