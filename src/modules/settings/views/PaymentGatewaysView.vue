<script setup lang="ts">
import { CreditCard, PlugZap } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage, validationErrors } from '@/app/http'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import PageLoader from '@/components/ui/PageLoader.vue'
import { useFormat } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'
import {
  type FieldRules,
  type Gateway,
  type GatewayBranch,
  type Provider,
  loadGateways,
  removeGateway,
  saveGateway,
  testGateway,
} from '@/modules/settings/gateways'

const { t, locale } = useI18n()
const toast = useToast()
const format = useFormat()

const PROVIDERS: Provider[] = ['tabby', 'aps']
const branches = ref<GatewayBranch[]>([])
const fields = ref<FieldRules | null>(null)
const loaded = ref(false)
const testing = ref<string | null>(null)
const results = reactive<Record<string, { ok: boolean; message: string }>>({})

onMounted(async () => {
  try {
    const data = await loadGateways()
    branches.value = data.branches
    fields.value = data.fields
  } catch (error) {
    toast.error(errorMessage(error, t('common.something_wrong')))
  } finally {
    loaded.value = true
  }
})

function branchName(b: GatewayBranch): string {
  return locale.value === 'ar' && b.name_ar ? b.name_ar : b.name_en
}

function status(g: Gateway): { tone: 'success' | 'warning' | 'neutral' | 'info'; label: string } {
  if (!g.ready)
    return g.source === 'none'
      ? { tone: 'neutral', label: t('gateways.status.not_set') }
      : { tone: 'warning', label: t('gateways.status.off') }
  return g.test_mode ? { tone: 'info', label: t('gateways.status.on_test') } : { tone: 'success', label: t('gateways.status.on_live') }
}

async function test(b: GatewayBranch, provider: Provider): Promise<void> {
  const key = `${b.id}|${provider}`
  testing.value = key
  try {
    results[key] = await testGateway(b.id, provider)
  } catch (error) {
    results[key] = { ok: false, message: errorMessage(error, t('common.something_wrong')) }
  } finally {
    testing.value = null
  }
}

/* The edit dialog. */
const editing = ref<{ branch: GatewayBranch; provider: Provider } | null>(null)
const dialogOpen = computed({
  get: () => editing.value !== null,
  set: (open: boolean) => {
    if (!open) editing.value = null
  },
})
const form = reactive<{ is_active: boolean; test_mode: boolean; password: string; credentials: Record<string, string> }>({
  is_active: true,
  test_mode: true,
  password: '',
  credentials: {},
})
const errors = ref<Record<string, string>>({})
const saving = ref(false)
const removing = ref(false)

const editingFields = computed(() => (editing.value && fields.value ? Object.entries(fields.value[editing.value.provider]) : []))
const editingGateway = computed(() => (editing.value ? editing.value.branch.gateways[editing.value.provider] : null))

function edit(branch: GatewayBranch, provider: Provider): void {
  const g = branch.gateways[provider]
  editing.value = { branch, provider }
  errors.value = {}
  form.is_active = g.source === 'none' ? true : g.is_active
  form.test_mode = g.test_mode
  form.password = ''
  form.credentials = Object.fromEntries(
    Object.entries(fields.value?.[provider] ?? {}).map(([name, rule]) => [
      name,
      rule.secret ? '' : (g.fields[name]?.value ?? (name === 'merchant_code' ? 'SA' : name === 'sha_type' ? 'sha256' : '')),
    ]),
  )
}

function placeholder(name: string): string {
  const hint = editingGateway.value?.fields[name]?.hint
  return hint ? t('gateways.keep_saved', { hint }) : ''
}

function replace(updated: Gateway): void {
  if (!editing.value) return
  editing.value.branch.gateways[editing.value.provider] = updated
  delete results[`${editing.value.branch.id}|${editing.value.provider}`]
}

function showErrors(error: unknown): void {
  const invalid = validationErrors(error)
  if (invalid) errors.value = Object.fromEntries(Object.entries(invalid.errors).map(([key, value]) => [key, value[0] ?? '']))
  else toast.error(errorMessage(error, t('common.something_wrong')))
}

async function save(): Promise<void> {
  if (!editing.value) return
  saving.value = true
  errors.value = {}
  try {
    replace(await saveGateway(editing.value.branch.id, editing.value.provider, { ...form }))
    toast.success(t('gateways.saved'))
    editing.value = null
  } catch (error) {
    showErrors(error)
  } finally {
    saving.value = false
  }
}

async function remove(): Promise<void> {
  if (!editing.value) return
  if (!form.password) {
    errors.value = { password: t('gateways.password_needed') }
    return
  }
  removing.value = true
  try {
    replace(await removeGateway(editing.value.branch.id, editing.value.provider, form.password))
    toast.success(t('gateways.removed'))
    editing.value = null
  } catch (error) {
    showErrors(error)
  } finally {
    removing.value = false
  }
}
</script>

<template>
  <div>
    <PageHeader :title="t('gateways.title')" :subtitle="t('gateways.intro')" />

    <PageLoader v-if="!loaded" />
    <p v-else-if="!branches.length" class="text-sm text-muted">{{ t('gateways.no_branches') }}</p>
    <div v-else class="grid gap-6">
      <AppCard v-for="b in branches" :key="b.id" :title="branchName(b)">
        <template #actions>
          <span class="text-xs text-muted" dir="ltr">{{ b.app_code }}</span>
        </template>
        <div class="grid gap-4 lg:grid-cols-2">
          <section v-for="p in PROVIDERS" :key="p" class="rounded-lg border border-line p-4">
            <header class="mb-3 flex items-center justify-between gap-3">
              <div class="flex items-center gap-2">
                <component :is="p === 'tabby' ? PlugZap : CreditCard" class="size-4 text-muted" />
                <h3 class="font-semibold text-ink">{{ t(`gateways.provider.${p}`) }}</h3>
              </div>
              <AppBadge :tone="status(b.gateways[p]).tone">{{ status(b.gateways[p]).label }}</AppBadge>
            </header>

            <dl class="grid gap-1.5 text-sm">
              <div v-for="(f, name) in b.gateways[p].fields" :key="name" class="flex justify-between gap-3">
                <dt class="text-muted">{{ t(`gateways.field.${name}`) }}</dt>
                <dd class="truncate font-mono text-xs text-ink" dir="ltr">{{ f.value ?? f.hint ?? '—' }}</dd>
              </div>
            </dl>

            <p class="mt-3 text-xs text-muted">
              <template v-if="b.gateways[p].source === 'server'">{{ t('gateways.from_server') }}</template>
              <template v-else-if="b.gateways[p].keys_changed_at">
                {{ t('gateways.changed', { when: format.relative(b.gateways[p].keys_changed_at!), who: b.gateways[p].updated_by ?? '—' }) }}
              </template>
            </p>

            <p
              v-if="results[`${b.id}|${p}`]"
              class="mt-3 rounded-lg px-3 py-2 text-sm"
              :class="results[`${b.id}|${p}`]!.ok ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger'"
            >
              {{ results[`${b.id}|${p}`]!.message }}
            </p>

            <div class="mt-4 flex flex-wrap gap-2">
              <AppButton size="sm" variant="primary" @click="edit(b, p)">{{
                b.gateways[p].source === 'none' ? t('gateways.add') : t('gateways.edit')
              }}</AppButton>
              <AppButton size="sm" :disabled="!b.gateways[p].ready" :loading="testing === `${b.id}|${p}`" @click="test(b, p)">{{
                t('gateways.test')
              }}</AppButton>
            </div>
          </section>
        </div>
      </AppCard>
    </div>

    <AppDialog
      v-model:open="dialogOpen"
      :title="editing ? `${t(`gateways.provider.${editing.provider}`)} · ${branchName(editing.branch)}` : ''"
      size="lg"
    >
      <form v-if="editing" id="gateway-form" novalidate class="grid gap-4" autocomplete="off" @submit.prevent="save">
        <p v-if="editing.provider === 'tabby'" class="text-sm text-ink-soft">{{ t('gateways.tabby_hint') }}</p>
        <p v-else class="text-sm text-ink-soft">{{ t('gateways.aps_hint') }}</p>

        <div class="grid gap-4 sm:grid-cols-2">
          <template v-for="[name, rule] in editingFields" :key="name">
            <label v-if="name === 'sha_type'" class="block">
              <span class="mb-1.5 block text-sm font-medium text-ink-soft">{{ t('gateways.field.sha_type') }}</span>
              <select v-model="form.credentials[name]" class="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm" dir="ltr">
                <option value="sha256">SHA-256</option>
                <option value="sha512">SHA-512</option>
              </select>
            </label>
            <AppInput
              v-else
              v-model="form.credentials[name]"
              :label="t(`gateways.field.${name}`)"
              :type="rule.secret ? 'password' : 'text'"
              dir="ltr"
              autocomplete="off"
              spellcheck="false"
              :placeholder="rule.secret ? placeholder(name) : ''"
              :required="rule.required && !(rule.secret && editingGateway?.fields[name]?.set)"
              :error="errors[`credentials.${name}`]"
            />
          </template>
        </div>

        <AppCheckbox v-model="form.is_active" :label="t('gateways.active')" :description="t('gateways.active_hint')" />
        <AppCheckbox
          v-model="form.test_mode"
          :label="t('gateways.test_mode')"
          :description="t(`gateways.test_mode_hint_${editing.provider}`)"
        />

        <div class="rounded-lg border border-line bg-surface-muted p-3">
          <AppInput
            v-model="form.password"
            :label="t('gateways.password')"
            :hint="t('gateways.password_hint')"
            type="password"
            autocomplete="current-password"
            :error="errors.password"
            required
          />
        </div>
      </form>
      <template #footer>
        <AppButton v-if="editingGateway?.source === 'settings'" variant="danger" class="me-auto" :loading="removing" @click="remove">
          {{ t('gateways.remove') }}
        </AppButton>
        <AppButton @click="dialogOpen = false">{{ t('common.cancel') }}</AppButton>
        <AppButton type="submit" form="gateway-form" variant="primary" :loading="saving">{{ t('common.save') }}</AppButton>
      </template>
    </AppDialog>
  </div>
</template>
