import { onMounted, ref, watch, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { errorMessage } from '@/app/http'
import { useToast } from '@/composables/useToast'
import type { Paged } from './api'

type Query = Record<string, string | number | boolean | null | undefined>

/**
 * A paged list whose filters live in the address bar: changing a filter reloads from page one and
 * updates the query string, so the view can be bookmarked or shared.
 */
export function usePagedList<T>(fetch: (query: Query) => Promise<Paged<T>>, filters: Record<string, string>) {
  const { t } = useI18n()
  const toast = useToast()
  const router = useRouter()

  const page = ref<Paged<T> | null>(null) as Ref<Paged<T> | null>
  const loading = ref(false)
  const perPage = ref(50)

  async function load(pageNo = 1): Promise<void> {
    loading.value = true
    try {
      page.value = await fetch({ ...filters, page: pageNo, per_page: perPage.value })
    } catch (error) {
      toast.error(errorMessage(error, t('common.something_wrong')))
    } finally {
      loading.value = false
    }
  }

  /** For ListPager's change event. */
  function changePage(pageNo: number, size: number): void {
    perPage.value = size
    void load(pageNo)
  }

  watch(filters, () => {
    void router.replace({ query: Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) })
    void load()
  })
  onMounted(() => load())

  return { page, loading, load, changePage }
}
