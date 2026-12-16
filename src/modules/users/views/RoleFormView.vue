<script setup lang="ts">
import { Copy } from 'lucide-vue-next'
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { errorMessage, validationErrors } from '@/app/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppInput from '@/components/ui/AppInput.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useToast } from '@/composables/useToast'
import UsersTabs from '@/modules/users/components/UsersTabs.vue'
import { usersApi, type AppRole } from '@/modules/users/api'

/** A role: its names and the permissions it gives, by module; a new one can start from another. */
const props = defineProps<{ id?: string }>()
const i18n = useI18n()
const { t, locale } = i18n
const te = (key: string) => i18n.te(key)
const route = useRoute()
const router = useRouter()
const toast = useToast()

const catalogue = ref<Record<string, Record<string, string>>>({})
const roles = ref<AppRole[]>([])
const role = ref<AppRole | null>(null)
const saving = ref(false)
const errors = ref<Record<string, string>>({})
const form = reactive({ name_en: '', name_ar: '', permissions: new Set<string>() })

/** Loads the role, or a new one (copied from another when asked). Runs again when the page
 * changes from one role to another, or to a new copy: the same page stays on screen then. */
async function load(): Promise<void> {
  if (!Object.keys(catalogue.value).length) catalogue.value = await usersApi.permissions()
  roles.value = await usersApi.roles()
  role.value = props.id ? (roles.value.find((r) => r.id === props.id) ?? null) : null
  const from = role.value ?? roles.value.find((r) => r.id === route.query.from)
  Object.assign(form, {
    name_en: role.value?.name_en ?? '',
    name_ar: role.value?.name_ar ?? '',
    permissions: new Set(from?.permissions ?? []),
  })
  errors.value = {}
}
watch(
  () => [props.id, route.query.from],
  () => void load(),
  { immediate: true },
)

/** Modules with their permissions; one shared by two modules is shown once. */
const groups = computed(() => {
  const seen = new Set<string>()
  return Object.entries(catalogue.value)
    .map(([group, perms]) => ({
      group,
      perms: Object.entries(perms)
        .filter(([key]) => !seen.has(key) && seen.add(key))
        .map(([key, text]) => ({ key, text: label(key, text) })),
    }))
    .filter((g) => g.perms.length)
})
const label = (key: string, fallback: string) => {
  const k = `permissions.labels.${key.replace('.', '_')}`
  return te(k) ? t(k) : fallback
}
const groupName = (g: string) => (te(`permissions.groups.${g}`) ? t(`permissions.groups.${g}`) : g)
const allIn = (keys: string[]) => keys.every((k) => form.permissions.has(k))
function toggle(key: string, on: boolean): void {
  const next = new Set(form.permissions)
  if (on) next.add(key)
  else next.delete(key)
  form.permissions = next
}
function toggleGroup(keys: string[], on: boolean): void {
  const next = new Set(form.permissions)
  keys.forEach((k) => (on ? next.add(k) : next.delete(k)))
  form.permissions = next
}
const local = (r: AppRole) => (locale.value === 'ar' && r.name_ar) || r.name_en

async function save(): Promise<void> {
  saving.value = true
  errors.value = {}
  try {
    await usersApi.saveRole(props.id ?? null, { name_en: form.name_en, name_ar: form.name_ar, permissions: [...form.permissions] })
    toast.success(t('users.role_saved'))
    await router.push({ name: 'roles' })
  } catch (e) {
    const invalid = validationErrors(e)
    if (invalid) errors.value = Object.fromEntries(Object.entries(invalid.errors).map(([k, v]) => [k, v[0] ?? '']))
    else toast.error(errorMessage(e, t('common.something_wrong')))
  } finally {
    saving.value = false
  }
}

async function remove(): Promise<void> {
  if (!props.id) return
  try {
    await usersApi.removeRole(props.id)
    await router.push({ name: 'roles' })
  } catch (e) {
    toast.error(errorMessage(e, t('common.something_wrong')))
  }
}
</script>

<template>
  <form novalidate @submit.prevent="save">
    <PageHeader :title="id ? local(role ?? ({ name_en: '', name_ar: '' } as AppRole)) || t('users.role') : t('users.new_role')">
      <template #actions>
        <AppButton v-if="id && role && !role.is_system" variant="ghost" @click="remove">{{ t('common.delete') }}</AppButton>
        <AppButton v-if="id" :icon="Copy" :to="{ name: 'roles.create', query: { from: id } }">{{ t('users.copy_role') }}</AppButton>
        <AppButton :to="{ name: 'roles' }">{{ t('common.cancel') }}</AppButton>
        <AppButton type="submit" variant="primary" :loading="saving">{{ t('common.save') }}</AppButton>
      </template>
    </PageHeader>
    <UsersTabs />

    <AppCard class="mb-6">
      <div class="grid gap-4 sm:grid-cols-2">
        <AppInput v-model="form.name_en" :label="t('users.role_name_en')" required :error="errors.name_en" />
        <AppInput v-model="form.name_ar" :label="t('users.role_name_ar')" dir="rtl" required :error="errors.name_ar" />
      </div>
      <p v-if="role?.is_system" class="mt-3 text-xs text-muted">{{ t('users.standard_hint') }}</p>
      <p class="mt-3 text-sm text-ink-soft">{{ t('users.chosen', { n: form.permissions.size }) }}</p>
    </AppCard>

    <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      <AppCard v-for="g in groups" :key="g.group">
        <div class="mb-3 flex items-center justify-between gap-2">
          <h2 class="text-sm font-semibold text-ink">{{ groupName(g.group) }}</h2>
          <button
            type="button"
            class="text-xs text-primary hover:underline"
            @click="
              toggleGroup(
                g.perms.map((p) => p.key),
                !allIn(g.perms.map((p) => p.key)),
              )
            "
          >
            {{ allIn(g.perms.map((p) => p.key)) ? t('users.none') : t('users.all') }}
          </button>
        </div>
        <AppCheckbox
          v-for="p in g.perms"
          :key="p.key"
          class="mb-2"
          :label="p.text"
          :model-value="form.permissions.has(p.key)"
          @update:model-value="(on: boolean) => toggle(p.key, on)"
        />
      </AppCard>
    </div>
  </form>
</template>
