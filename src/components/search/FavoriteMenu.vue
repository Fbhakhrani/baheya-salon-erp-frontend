<script setup lang="ts">
import { ask } from '@/composables/useAsk'
import { Check, ChevronDown, Pencil, Star, Trash2 } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage, validationErrors } from '@/app/http'
import { useToast } from '@/composables/useToast'
import { useSession } from '@/modules/auth/session'
import FavoriteForm, { type FavoriteFormErrors, type FavoriteFormValues } from './FavoriteForm.vue'
import { favoriteName } from './query'
import type { Favorite } from './types'
import type { SearchController } from './useSearch'

const props = defineProps<{ search: SearchController; defaultName: string }>()

const { t, locale } = useI18n()
const toast = useToast()
const session = useSession()

/** "new" while saving the current search, a favorite id while editing that favorite. */
const editing = ref<string | null>(null)
const form = ref<FavoriteFormValues>({ nameEn: '', nameAr: '', isDefault: false, isShared: false })
const errors = ref<FavoriteFormErrors>({})
const saving = ref(false)

/** Favorites in alphabetical order of the name shown in the current language. */
const sorted = computed(() =>
  [...props.search.favorites.value].sort((a, b) =>
    favoriteName(a, locale.value).localeCompare(favoriteName(b, locale.value), locale.value),
  ),
)

const canDelete = (favorite: Favorite) => favorite.is_mine || (favorite.is_shared && !!session.user?.is_owner)

function close(): void {
  editing.value = null
  errors.value = {}
}

/** Saving a new search: the current language's name starts with the list title. */
function startSave(): void {
  if (editing.value === 'new') return close()
  form.value = {
    nameEn: locale.value === 'en' ? props.defaultName : '',
    nameAr: locale.value === 'ar' ? props.defaultName : '',
    isDefault: false,
    isShared: false,
  }
  errors.value = {}
  editing.value = 'new'
}

function startEdit(favorite: Favorite): void {
  form.value = {
    nameEn: favorite.name_en ?? '',
    nameAr: favorite.name_ar ?? '',
    isDefault: favorite.is_default,
    isShared: favorite.is_shared,
  }
  errors.value = {}
  editing.value = favorite.id
}

async function submit(): Promise<void> {
  const values = { ...form.value, nameEn: form.value.nameEn.trim(), nameAr: form.value.nameAr.trim() }
  if (!values.nameEn && !values.nameAr) {
    errors.value = { [locale.value === 'ar' ? 'ar' : 'en']: t('search.name_required') }
    return
  }

  saving.value = true
  errors.value = {}
  try {
    if (editing.value === 'new') {
      await props.search.saveFavorite(values)
      toast.success(t('search.favorite_saved'))
    } else if (editing.value) {
      await props.search.updateFavorite(editing.value, values)
      toast.success(t('search.favorite_updated'))
    }
    close()
  } catch (e) {
    const fields = validationErrors(e)?.errors
    errors.value =
      fields?.name_en || fields?.name_ar
        ? { en: fields.name_en ? t('search.name_taken') : undefined, ar: fields.name_ar ? t('search.name_taken') : undefined }
        : { general: errorMessage(e, t('common.something_wrong')) }
  } finally {
    saving.value = false
  }
}

async function remove(favorite: Favorite): Promise<void> {
  if (!(await ask.confirm(t('search.confirm_delete', { name: favoriteName(favorite, locale.value) })))) return
  try {
    await props.search.deleteFavorite(favorite)
    if (editing.value === favorite.id) close()
  } catch (e) {
    toast.error(errorMessage(e, t('common.something_wrong')))
  }
}
</script>

<template>
  <div>
    <h3 class="mb-1 flex items-center gap-2 px-3 py-1.5 text-xs font-semibold tracking-wide text-muted uppercase">
      <Star class="size-3.5" /> {{ t('search.favorites') }}
    </h3>
    <ul>
      <li v-for="favorite in sorted" :key="favorite.id">
        <div class="group flex items-center">
          <button
            type="button"
            class="menu-item min-w-0 flex-1"
            :aria-pressed="search.state.value.favorite?.id === favorite.id"
            @click="search.applyFavorite(favorite)"
          >
            <Check class="size-4 shrink-0" :class="search.state.value.favorite?.id === favorite.id ? 'text-ink' : 'invisible'" />
            <span class="flex-1 truncate">{{ favoriteName(favorite, locale) }}</span>
            <span v-if="favorite.is_default" class="text-[10px] font-semibold text-muted uppercase">{{ t('search.default') }}</span>
            <span v-if="favorite.is_shared" class="text-[10px] font-semibold text-info uppercase">{{ t('search.shared') }}</span>
          </button>
          <button
            v-if="favorite.is_mine"
            type="button"
            class="grid size-7 shrink-0 place-items-center rounded-md text-subtle opacity-0 group-hover:opacity-100 hover:bg-surface-muted hover:text-ink focus:opacity-100"
            :class="{ 'opacity-100': editing === favorite.id }"
            :aria-label="t('search.edit_favorite', { name: favoriteName(favorite, locale) })"
            :aria-expanded="editing === favorite.id"
            @click="editing === favorite.id ? close() : startEdit(favorite)"
          >
            <Pencil class="size-3.5" />
          </button>
          <button
            v-if="canDelete(favorite)"
            type="button"
            class="me-2 grid size-7 shrink-0 place-items-center rounded-md text-subtle opacity-0 group-hover:opacity-100 hover:bg-danger-soft hover:text-danger focus:opacity-100"
            :aria-label="t('search.delete_favorite', { name: favoriteName(favorite, locale) })"
            @click="remove(favorite)"
          >
            <Trash2 class="size-3.5" />
          </button>
          <span v-else class="me-2" />
        </div>
        <FavoriteForm
          v-if="editing === favorite.id"
          v-model="form"
          class="mb-1 border-y border-line bg-surface-muted/50 pt-2"
          :saving="saving"
          :errors="errors"
          :submit-label="t('common.save')"
          @submit="submit"
          @cancel="close"
        />
      </li>
      <li v-if="search.favorites.value.length" role="separator" class="my-1 border-t border-line" />
      <li>
        <button type="button" class="menu-item" :aria-expanded="editing === 'new'" @click="startSave">
          <span class="size-4" />
          <span class="flex-1">{{ t('search.save_current') }}</span>
          <ChevronDown class="size-4 text-subtle transition-transform" :class="{ 'rotate-180': editing === 'new' }" />
        </button>
        <FavoriteForm
          v-if="editing === 'new'"
          v-model="form"
          :saving="saving"
          :errors="errors"
          :submit-label="t('common.save')"
          @submit="submit"
          @cancel="close"
        />
      </li>
    </ul>
  </div>
</template>
