import { computed, ref, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { http } from '@/app/http'
import * as logic from './query'
import type { CustomFilter, Favorite, FieldValue, Localized, SearchDefinition, SearchState } from './types'

export interface UseSearchOptions {
  /** API base of the panel, e.g. "/search/clients". */
  base: string
  /** Current list sort, saved with a favorite. */
  getSort: () => string
  /** Called when a favorite with a saved sort is applied. */
  setSort: (sort: string) => void
}

/**
 * State and actions of an Odoo-style search panel: facets, filters, group-bys and favorites.
 * The panel component renders it; the list composable reacts to `query`.
 */
export function useSearch(options: UseSearchOptions) {
  const { t, locale } = useI18n()

  const definition = shallowRef<SearchDefinition | null>(null)
  const state = ref<SearchState>(logic.emptyState())
  const favorites = ref<Favorite[]>([])
  const defaultFavoriteId = ref<string | null>(null)

  const query = computed(() => logic.toQuery(state.value))
  const groupBy = computed(() => query.value.group_by ?? [])
  const facets = computed(() => (definition.value ? logic.facets(state.value, definition.value, locale.value, t) : []))

  async function loadDefinition(): Promise<SearchDefinition> {
    if (!definition.value) {
      const { data } = await http.get<{ data: SearchDefinition }>(options.base)
      definition.value = data.data
    }
    return definition.value
  }

  async function loadFavorites(): Promise<void> {
    const { data } = await http.get<{ data: Favorite[]; default_id: string | null }>(`${options.base}/favorites`)
    favorites.value = data.data
    defaultFavoriteId.value = data.default_id
  }

  function set(next: SearchState): void {
    state.value = next
  }

  function addFieldValue(key: string, value: FieldValue): void {
    set(logic.addFieldValue(state.value, key, value))
  }

  function toggleFilter(key: string): void {
    const filters = state.value.filters.includes(key) ? state.value.filters.filter((k) => k !== key) : [...state.value.filters, key]
    set({ ...state.value, filters })
  }

  function toggleDate(key: string, option: string): void {
    const timezone = definition.value?.timezone ?? 'Asia/Riyadh'
    const selected = logic.togglePeriod(state.value.dates[key] ?? [], option, timezone)
    const dates = { ...state.value.dates }
    if (selected.length) dates[key] = selected
    else delete dates[key]
    set({ ...state.value, dates })
  }

  function addCustom(filter: CustomFilter): void {
    set({ ...state.value, custom: [...state.value.custom, filter] })
  }

  /** Toggles a group-by; a date field switches interval instead of adding a second level. */
  function toggleGroupBy(spec: string): void {
    const { field } = logic.parseGroupBy(spec)
    const current = state.value.groupBy
    if (current.includes(spec)) {
      set({ ...state.value, groupBy: current.filter((g) => g !== spec) })
      return
    }
    const sameField = current.findIndex((g) => logic.parseGroupBy(g).field === field)
    const groupBy = sameField >= 0 ? current.map((g, i) => (i === sameField ? spec : g)) : [...current, spec]
    set({ ...state.value, groupBy })
  }

  function removeFacet(id: string): void {
    if (definition.value) set(logic.removeFacet(state.value, id, definition.value))
  }

  /** Backspace in an empty search box removes the last facet. */
  function removeLastFacet(): void {
    const last = facets.value.at(-1)
    if (last) removeFacet(last.id)
  }

  function clear(): void {
    set(logic.emptyState())
  }

  /** Selecting a favorite replaces the whole search, like in Odoo. */
  function applyFavorite(favorite: Favorite): void {
    if (state.value.favorite?.id === favorite.id) {
      clear()
      return
    }
    set({
      ...logic.emptyState(),
      favorite: { id: favorite.id, name_en: favorite.name_en, name_ar: favorite.name_ar, query: favorite.query },
    })
    if (favorite.sort) options.setSort(favorite.sort)
  }

  async function saveFavorite(input: { nameEn: string; nameAr: string; isDefault: boolean; isShared: boolean }): Promise<Favorite> {
    const { data } = await http.post<Favorite>(`${options.base}/favorites`, {
      name_en: input.nameEn || null,
      name_ar: input.nameAr || null,
      query: query.value,
      sort: options.getSort(),
      is_default: input.isDefault,
      is_shared: input.isShared,
    })
    await loadFavorites()
    set({ ...logic.emptyState(), favorite: { id: data.id, name_en: data.name_en, name_ar: data.name_ar, query: data.query } })
    return data
  }

  /** Rename a favorite or change its default / shared flags. Only the author can. */
  async function updateFavorite(
    id: string,
    input: { nameEn: string; nameAr: string; isDefault: boolean; isShared: boolean },
  ): Promise<Favorite> {
    const { data } = await http.patch<Favorite>(`${options.base}/favorites/${id}`, {
      name_en: input.nameEn || null,
      name_ar: input.nameAr || null,
      is_default: input.isDefault,
      is_shared: input.isShared,
    })
    await loadFavorites()
    // The facet of an applied favorite shows its new name straight away.
    if (state.value.favorite?.id === id)
      set({ ...state.value, favorite: { ...state.value.favorite, name_en: data.name_en, name_ar: data.name_ar } })
    return data
  }

  async function deleteFavorite(favorite: Favorite): Promise<void> {
    await http.delete(`${options.base}/favorites/${favorite.id}`)
    if (state.value.favorite?.id === favorite.id) clear()
    await loadFavorites()
  }

  /** Records of a relation field matching the typed text ("Search Branch for: ol" ▸). */
  async function lookup(field: string, term: string): Promise<{ id: string; label: Localized }[]> {
    const { data } = await http.get<{ data: { id: string; label: Localized }[] }>(`${options.base}/lookup/${field}`, { params: { term } })
    return data.data
  }

  return {
    definition,
    state,
    query,
    groupBy,
    facets,
    favorites,
    defaultFavoriteId,
    loadDefinition,
    loadFavorites,
    set,
    addFieldValue,
    toggleFilter,
    toggleDate,
    addCustom,
    toggleGroupBy,
    removeFacet,
    removeLastFacet,
    clear,
    applyFavorite,
    saveFavorite,
    updateFavorite,
    deleteFavorite,
    lookup,
  }
}

export type SearchController = ReturnType<typeof useSearch>
