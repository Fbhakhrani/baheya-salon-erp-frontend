import { computed, reactive, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { http } from '@/app/http'
import { groupLabel, isEmpty } from '@/components/search/query'
import type { GroupsResponse, SearchState } from '@/components/search/types'
import { useSearch } from '@/components/search/useSearch'
import type { Paginated } from '@/types/api'

/** Records shown per open group, as in Odoo. */
const GROUP_LIMIT = 80

export interface PathSegment {
  by: string
  value: string | number | boolean | null
}

export interface GroupNode<T> {
  id: string
  path: PathSegment[]
  label: string
  count: number
  depth: number
  open: boolean
  loading: boolean
  children: GroupNode<T>[] | null
  records: T[] | null
  page: number
}

export type ListRow<T> =
  | { kind: 'group'; key: string; node: GroupNode<T> }
  | { kind: 'record'; key: string; record: T; depth: number }
  | { kind: 'pager'; key: string; node: GroupNode<T> }

export interface UseListViewOptions {
  /** Records endpoint, e.g. "/clients". */
  endpoint: string
  /** Search panel API, e.g. "/search/clients". */
  searchBase: string
  sort?: string
  include?: string
  /** Fixed parameters sent with every request (e.g. which kind of record this list shows). */
  params?: Record<string, string>
}

/**
 * A server-side list with an Odoo-style search panel: facets, filters, favorites and
 * collapsible groups. The search, sort and page live in the URL, so a list can be bookmarked,
 * shared and survives a refresh.
 */
export function useListView<T extends { id: string }>(options: UseListViewOptions) {
  const route = useRoute()
  const router = useRouter()
  const { t, locale } = useI18n()

  const defaultSort = options.sort ?? '-created_at'
  const state = reactive({
    sort: typeof route.query.sort === 'string' ? route.query.sort : defaultSort,
    page: Number(route.query.page ?? 1),
    perPage: Number(route.query.per_page ?? 20),
  })

  const search = useSearch({
    base: options.searchBase,
    getSort: () => state.sort,
    setSort: (sort) => (state.sort = sort),
  })

  const rows = ref<T[]>([]) as { value: T[] }
  const meta = ref<Paginated<T>['meta'] | null>(null)
  const groups = shallowRef<GroupNode<T>[]>([])
  const loading = ref(false)
  const ready = ref(false)
  const grouped = computed(() => search.groupBy.value.length > 0)
  let requestId = 0

  const q = () => JSON.stringify(search.query.value)

  async function fetchRecords(path: PathSegment[], page: number, perPage: number): Promise<Paginated<T>> {
    const params: Record<string, string | number> = { ...options.params, q: q(), sort: state.sort, page, per_page: perPage }
    if (path.length) params.path = JSON.stringify(path)
    if (options.include) params.include = options.include
    const { data } = await http.get<Paginated<T>>(options.endpoint, { params })
    return data
  }

  async function fetchGroups(path: PathSegment[], depth: number): Promise<GroupNode<T>[]> {
    const { data } = await http.get<{ data: GroupsResponse }>(`${options.searchBase}/groups`, {
      params: { ...options.params, q: q(), path: JSON.stringify(path) },
    })
    return data.data.groups.map((group) => {
      const nodePath = [...path, { by: data.data.by, value: group.value }]
      return {
        id: JSON.stringify(nodePath),
        path: nodePath,
        label: groupLabel(group, data.data.interval, locale.value, t),
        count: group.count,
        depth,
        open: false,
        loading: false,
        children: null,
        records: null,
        page: 1,
      }
    })
  }

  async function load(): Promise<void> {
    const current = ++requestId
    loading.value = true
    try {
      if (grouped.value) {
        const top = await fetchGroups([], 0)
        if (current !== requestId) return
        groups.value = top
        rows.value = []
        meta.value = null
      } else {
        const data = await fetchRecords([], state.page, state.perPage)
        if (current !== requestId) return
        rows.value = data.data
        meta.value = data.meta
        groups.value = []
      }
    } finally {
      if (current === requestId) loading.value = false
    }
    syncUrl()
  }

  function syncUrl(): void {
    const query: Record<string, string> = { sort: state.sort }
    if (!isEmpty(search.state.value)) query.search = JSON.stringify(search.state.value)
    if (!grouped.value) {
      query.page = String(state.page)
      query.per_page = String(state.perPage)
    }
    void router.replace({ query })
  }

  /** Opens or closes a group, loading its sub-groups or records the first time. */
  async function toggleGroup(node: GroupNode<T>): Promise<void> {
    node.open = !node.open
    if (node.open && node.children === null && node.records === null) {
      node.loading = true
      groups.value = [...groups.value]
      try {
        if (node.depth + 1 < search.groupBy.value.length) node.children = await fetchGroups(node.path, node.depth + 1)
        else node.records = (await fetchRecords(node.path, 1, GROUP_LIMIT)).data
      } finally {
        node.loading = false
      }
    }
    groups.value = [...groups.value]
  }

  async function groupPage(node: GroupNode<T>, page: number): Promise<void> {
    node.loading = true
    groups.value = [...groups.value]
    try {
      node.records = (await fetchRecords(node.path, page, GROUP_LIMIT)).data
      node.page = page
    } finally {
      node.loading = false
      groups.value = [...groups.value]
    }
  }

  /** Groups and their open contents as table rows. */
  const tableRows = computed<ListRow<T>[]>(() => {
    if (!grouped.value) return rows.value.map((record) => ({ kind: 'record', key: record.id, record, depth: 0 }))
    const out: ListRow<T>[] = []
    const walk = (nodes: GroupNode<T>[]) => {
      for (const node of nodes) {
        out.push({ kind: 'group', key: node.id, node })
        if (!node.open) continue
        if (node.children) walk(node.children)
        for (const record of node.records ?? []) out.push({ kind: 'record', key: `${node.id}/${record.id}`, record, depth: node.depth + 1 })
      }
    }
    walk(groups.value)
    return out
  })

  function groupPages(node: GroupNode<T>): { from: number; to: number; last: number } {
    const from = (node.page - 1) * GROUP_LIMIT + 1
    return { from, to: Math.min(node.page * GROUP_LIMIT, node.count), last: Math.ceil(node.count / GROUP_LIMIT) }
  }

  function setSort(sort: string): void {
    state.sort = sort
    state.page = 1
    void load()
  }

  function setPage(page: number, perPage = state.perPage): void {
    state.page = page
    state.perPage = perPage
    void load()
  }

  /** Records matching the search: the page total, or the sum of the groups. */
  const total = computed(() => (grouped.value ? groups.value.reduce((sum, node) => sum + node.count, 0) : (meta.value?.total ?? null)))

  /** Reads the search from the URL, or applies the default favorite, then loads. */
  async function init(): Promise<void> {
    await Promise.all([search.loadDefinition(), search.loadFavorites()])

    const fromUrl = route.query.search
    if (typeof fromUrl === 'string') {
      try {
        search.set({ ...search.state.value, ...(JSON.parse(fromUrl) as Partial<SearchState>) })
      } catch {
        // A damaged link just opens the list unfiltered.
      }
    } else {
      const fallback = search.favorites.value.find((f) => f.id === search.defaultFavoriteId.value)
      if (fallback) search.applyFavorite(fallback)
    }

    ready.value = true
    await load()

    watch(
      () => q(),
      () => {
        state.page = 1
        void load()
      },
    )
  }

  return {
    search,
    rows,
    meta,
    groups,
    grouped,
    loading,
    ready,
    state,
    tableRows,
    total,
    init,
    load,
    toggleGroup,
    groupPage,
    groupPages,
    setSort,
    setPage,
  }
}
