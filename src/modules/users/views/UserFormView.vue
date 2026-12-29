<script setup lang="ts">
import { useFormat } from '@/composables/useFormat'
import { KeyRound, Plus, ShieldCheck, Trash2 } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { errorMessage, validationErrors } from '@/app/http'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { revealFirstError } from '@/composables/useFirstError'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import { servicesApi } from '@/modules/services/api'
import UsersTabs from '@/modules/users/components/UsersTabs.vue'
import { usersApi, type AppRole, type AppUser } from '@/modules/users/api'
import type { Branch } from '@/types/api'

/**
 * A user: who they are, how they sign in, and what they may do where: each role is given for
 * one branch (a cashier at Ar Rayyan) or for every branch (an accountant).
 */
const props = defineProps<{ id?: string }>()
const { t, locale } = useI18n()
const router = useRouter()
const session = useSession()
const toast = useToast()

const roles = ref<AppRole[]>([])
const branches = ref<Branch[]>([])
const user = ref<AppUser | null>(null)
const saving = ref(false)
const errors = ref<Record<string, string>>({})
const changePassword = ref(!props.id)
const canManage = computed(() => session.can('users.manage'))
/** Only the owner turns two-step sign-in on or off, or resets a lost phone. */
const isOwner = computed(() => session.user?.is_owner === true)
const format = useFormat()
const resetting = ref(false)
const form = reactive<{
  name: string
  email: string
  phone: string
  locale: 'ar' | 'en'
  password: string
  is_active: boolean
  two_factor_required: boolean
  approval_limit: string
  roles: { role_id: string; branch_id: string | null }[]
}>({
  name: '',
  email: '',
  phone: '',
  locale: 'ar',
  password: '',
  is_active: true,
  two_factor_required: false,
  approval_limit: '0',
  roles: [],
})

onMounted(async () => {
  ;[roles.value, branches.value] = await Promise.all([usersApi.roles(), servicesApi.branches()])
  if (props.id) {
    user.value = await usersApi.get(props.id)
    Object.assign(form, {
      name: user.value.name,
      email: user.value.email,
      phone: user.value.phone ?? '',
      locale: user.value.locale,
      is_active: user.value.is_active,
      two_factor_required: user.value.two_factor_required,
      approval_limit: String(Number(user.value.approval_limit ?? 0)),
      roles: user.value.roles.map((r) => ({ role_id: r.role_id, branch_id: r.branch_id })),
    })
  } else {
    // A new user: one role at the first branch to start with.
    form.roles = [{ role_id: roles.value.find((r) => r.key === 'front_desk')?.id ?? '', branch_id: branches.value[0]?.id ?? null }]
  }
})

const local = (r: { name_en: string; name_ar: string | null }) => (locale.value === 'ar' && r.name_ar) || r.name_en
const roleOptions = computed(() => roles.value.map((r) => ({ value: r.id, label: local(r) })))
const branchOptions = computed(() => [
  { value: null, label: t('users.all_branches') },
  ...branches.value.map((b) => ({ value: b.id, label: local({ name_en: b.name_en, name_ar: b.name_ar }) })),
])
const roleOf = (id: string) => roles.value.find((r) => r.id === id)

async function save(): Promise<void> {
  saving.value = true
  errors.value = {}
  try {
    const input = {
      name: form.name,
      email: form.email,
      phone: form.phone || null,
      locale: form.locale,
      ...(props.id ? { is_active: form.is_active } : {}),
      ...(isOwner.value ? { two_factor_required: form.two_factor_required, approval_limit: form.approval_limit } : {}),
      ...(changePassword.value && form.password ? { password: form.password } : {}),
      roles: form.roles.filter((r) => r.role_id),
    }
    await usersApi.save(props.id ?? null, input)
    toast.success(t('users.saved'))
    await router.push({ name: 'users' })
  } catch (e) {
    const invalid = validationErrors(e)
    if (invalid) {
      errors.value = Object.fromEntries(
        Object.entries(invalid.errors).map(([k, v]) => [k.replace(/^roles\.\d+\..*$/, 'roles'), v[0] ?? '']),
      )
      // The first message is shown where Save was pressed, and its field brought into view.
      toast.error(errors.value.user ?? Object.values(errors.value)[0] ?? t('common.something_wrong'))
      void revealFirstError()
    } else toast.error(errorMessage(e, t('common.something_wrong')))
  } finally {
    saving.value = false
  }
}

async function resetTwoFactor(): Promise<void> {
  if (!props.id) return
  resetting.value = true
  try {
    user.value = await usersApi.resetTwoFactor(props.id)
    toast.success(t('two_factor.reset_done'))
  } catch (e) {
    toast.error(errorMessage(e, t('common.something_wrong')))
  } finally {
    resetting.value = false
  }
}
</script>

<template>
  <form novalidate @submit.prevent="save">
    <PageHeader :title="id ? form.name || t('users.user') : t('users.new_user')">
      <template #actions>
        <AppButton :to="{ name: 'users' }">{{ t('common.cancel') }}</AppButton>
        <AppButton v-if="canManage" type="submit" variant="primary" :loading="saving">{{ t('common.save') }}</AppButton>
      </template>
    </PageHeader>
    <UsersTabs />

    <div class="grid gap-6 xl:grid-cols-3">
      <div class="flex flex-col gap-6 xl:col-span-2">
        <AppCard :title="t('users.what_they_do')">
          <p class="mb-4 text-sm text-muted">{{ t('users.roles_hint') }}</p>
          <p v-if="user?.is_owner" class="mb-4 rounded-lg bg-primary-soft px-3 py-2 text-sm">{{ t('users.owner_hint') }}</p>
          <ul class="flex flex-col gap-3">
            <li v-for="(r, i) in form.roles" :key="i" class="rounded-lg border border-line p-3">
              <div class="flex flex-wrap items-end gap-3">
                <div class="min-w-56 flex-1">
                  <AppSelect v-model="r.role_id" :label="t('users.role')" :options="roleOptions" />
                </div>
                <div class="min-w-48 flex-1">
                  <AppSelect v-model="r.branch_id" :label="t('users.at_branch')" :options="branchOptions" />
                </div>
                <button
                  type="button"
                  class="mb-1 grid size-9 place-items-center rounded-lg text-subtle hover:bg-danger-soft hover:text-danger"
                  :aria-label="t('common.delete')"
                  @click="form.roles.splice(i, 1)"
                >
                  <Trash2 class="size-4" />
                </button>
              </div>
              <p v-if="roleOf(r.role_id)" class="mt-2 text-xs text-muted">
                {{ t('users.can_do', { n: roleOf(r.role_id)!.permissions.length }) }}:
                {{
                  roleOf(r.role_id)!
                    .permissions.slice(0, 6)
                    .map((p) => t(`permissions.labels.${p.replace('.', '_')}`))
                    .join(' · ')
                }}<template v-if="roleOf(r.role_id)!.permissions.length > 6"> …</template>
              </p>
            </li>
          </ul>
          <p v-if="errors.roles" class="mt-2 text-xs text-danger">{{ errors.roles }}</p>
          <button
            type="button"
            class="mt-3 inline-flex items-center gap-1.5 text-sm text-primary"
            @click="form.roles.push({ role_id: '', branch_id: branches[0]?.id ?? null })"
          >
            <Plus class="size-4" /> {{ t('users.add_role') }}
          </button>
          <p class="mt-3 text-xs text-muted">
            {{ t('users.roles_link') }}
            <RouterLink :to="{ name: 'roles' }" class="text-primary hover:underline">{{ t('users.roles') }}</RouterLink>
          </p>
        </AppCard>
      </div>

      <div class="flex flex-col gap-6">
        <AppCard :title="t('users.user')">
          <div class="flex flex-col gap-4">
            <AppInput v-model="form.name" :label="t('users.name')" required :error="errors.name" />
            <AppInput
              v-model="form.email"
              type="email"
              dir="ltr"
              :label="t('users.email')"
              required
              :hint="t('users.email_hint')"
              :error="errors.email"
            />
            <AppInput v-model="form.phone" type="tel" dir="ltr" :label="t('users.phone')" :error="errors.phone" />
            <AppSelect
              v-model="form.locale"
              :label="t('users.language')"
              :options="[
                { value: 'ar', label: 'العربية' },
                { value: 'en', label: 'English' },
              ]"
            />
            <AppCheckbox v-if="id" v-model="form.is_active" :label="t('users.active')" :description="t('users.active_hint')" />
            <p v-if="errors.is_active" class="text-xs text-danger">{{ errors.is_active }}</p>
            <AppBadge v-if="user?.is_owner" tone="brand" class="self-start">{{ t('users.owner') }}</AppBadge>
          </div>
        </AppCard>
        <AppCard :title="t('users.password')">
          <AppButton v-if="!changePassword" :icon="KeyRound" @click="changePassword = true">{{ t('users.set_password') }}</AppButton>
          <AppInput
            v-else
            v-model="form.password"
            type="password"
            autocomplete="new-password"
            :label="id ? t('users.new_password') : t('users.password')"
            :hint="t('users.password_hint')"
            :required="!id"
            :error="errors.password"
          />
        </AppCard>
        <AppCard :title="t('two_factor.title')" data-test="user-two-factor">
          <div class="flex flex-col gap-3">
            <AppCheckbox
              v-model="form.two_factor_required"
              :label="t('two_factor.require')"
              :description="t('two_factor.require_hint')"
              :disabled="!isOwner"
              data-test="two-factor-required"
            />
            <p v-if="!isOwner" class="text-xs text-muted">{{ t('two_factor.owner_only') }}</p>
            <p v-if="errors.two_factor_required" class="text-xs text-danger">{{ errors.two_factor_required }}</p>
            <template v-if="user?.two_factor_required">
              <AppBadge :tone="user.two_factor_linked ? 'success' : 'warning'" class="self-start" data-test="two-factor-status">
                <ShieldCheck class="size-3.5" />
                {{ user.two_factor_linked ? t('two_factor.linked') : t('two_factor.waiting') }}
              </AppBadge>
              <p v-if="user.two_factor_linked" class="text-xs text-muted">
                {{ t('two_factor.recovery_left', { n: user.two_factor_recovery_left ?? 0 }) }}
              </p>
              <AppButton
                v-if="isOwner && user.two_factor_linked"
                variant="secondary"
                :loading="resetting"
                data-test="two-factor-reset"
                @click="resetTwoFactor"
              >
                {{ t('two_factor.reset') }}
              </AppButton>
            </template>
          </div>
        </AppCard>
        <AppCard :title="t('users.approval_limit')">
          <p v-if="user?.is_owner" class="text-sm text-ink-soft">{{ t('users.approval_limit_owner_user') }}</p>
          <AppInput
            v-else-if="isOwner"
            v-model="form.approval_limit"
            type="number"
            min="0"
            step="0.01"
            dir="ltr"
            required
            :label="t('users.approval_limit_label')"
            :hint="t('users.approval_limit_hint')"
            :error="errors.approval_limit"
          />
          <!-- Read-only for anyone else: shown as text, not as a box that looks editable. -->
          <dl v-else class="text-sm" data-test="approval-limit-readonly">
            <dt class="text-ink-soft">{{ t('users.approval_limit_label') }}</dt>
            <dd class="mt-1 font-medium tabular-nums" dir="ltr">{{ format.money(form.approval_limit) }}</dd>
            <dd class="mt-2 text-xs text-ink-soft">{{ t('users.approval_limit_owner_only') }}</dd>
          </dl>
        </AppCard>
      </div>
    </div>
  </form>
</template>
