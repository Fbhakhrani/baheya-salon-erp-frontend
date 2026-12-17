<script setup lang="ts">
import { onKeyStroke } from '@vueuse/core'
import { ChevronLeft, ChevronRight, Download, ExternalLink, FileText, X } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import { useFormat } from '@/composables/useFormat'
import { chatterApi, closePreview, filePreview, fileSize, previewKind, type ChatterFile } from './api'

/** Shows an attached file: pictures, PDFs and text as they are, Word and Excel drawn in the page. */
defineProps<{ overlay?: boolean }>()

const { t } = useI18n()
const format = useFormat()

const file = computed(() => filePreview.file)
const kind = computed(() => (file.value ? previewKind(file.value.name) : 'none'))
const index = computed(() => filePreview.list.findIndex((f) => f.id === file.value?.id))

const url = ref<string | null>(null)
const text = ref('')
const rows = shallowRef<(string | number | boolean | Date | null)[][]>([])
const sheets = shallowRef<{ sheet: string; data: (string | number | boolean | Date | null)[][] }[]>([])
const sheet = ref(0)
const loading = ref(false)
const failed = ref(false)
const word = useTemplateRef<HTMLDivElement>('word')

function release(): void {
  if (url.value) URL.revokeObjectURL(url.value)
  url.value = null
}

function parseCsv(source: string): string[][] {
  const out: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < source.length; i++) {
    const c = source[i]
    if (quoted) {
      if (c === '"' && source[i + 1] === '"') {
        cell += '"'
        i++
      } else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"') quoted = true
    else if (c === ',') {
      row.push(cell)
      cell = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && source[i + 1] === '\n') i++
      row.push(cell)
      out.push(row)
      row = []
      cell = ''
    } else cell += c
  }
  if (cell !== '' || row.length) out.push([...row, cell])
  return out.slice(0, 2000)
}

async function load(f: ChatterFile | null): Promise<void> {
  release()
  text.value = ''
  rows.value = []
  sheets.value = []
  sheet.value = 0
  failed.value = false
  if (!f || previewKind(f.name) === 'none') return
  loading.value = true
  try {
    const blob = await chatterApi.blob(f)
    const k = previewKind(f.name)
    if (k === 'image' || k === 'pdf') url.value = URL.createObjectURL(blob)
    else if (k === 'text') text.value = (await blob.text()).slice(0, 500_000)
    else if (k === 'csv') rows.value = parseCsv(await blob.text())
    else if (k === 'excel') {
      const { default: readXlsxFile } = await import('read-excel-file/browser')
      sheets.value = (await readXlsxFile(blob)).map((s) => ({ sheet: s.sheet, data: s.data.slice(0, 2000) }))
    } else if (k === 'word') {
      const { renderAsync } = await import('docx-preview')
      loading.value = false
      await nextTick()
      if (word.value) {
        word.value.innerHTML = ''
        await renderAsync(blob, word.value, undefined, { inWrapper: true, ignoreLastRenderedPageBreak: true })
        fit()
      }
    }
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}

/** Word pages are A4 wide: shrink them to the pane. */
function fit(): void {
  const host = word.value
  const page = host?.querySelector<HTMLElement>('section.docx')
  if (!host || !page) return
  const scale = Math.min(1, (host.clientWidth - 32) / page.offsetWidth)
  host.style.setProperty('zoom', String(scale))
}

watch(file, (f) => void load(f), { immediate: true })
onBeforeUnmount(release)

const table = computed(() => (kind.value === 'csv' ? rows.value : (sheets.value[sheet.value]?.data ?? [])))

function cell(v: string | number | boolean | Date | null | undefined): string {
  if (v === null || v === undefined) return ''
  if (v instanceof Date) return format.date(v.toISOString())
  return String(v)
}

function go(step: number): void {
  const list = filePreview.list
  if (list.length < 2) return
  filePreview.file = list[(index.value + step + list.length) % list.length] ?? null
}

function openTab(): void {
  if (url.value) window.open(url.value, '_blank', 'noopener')
}

onKeyStroke('Escape', () => {
  if (file.value) closePreview()
})
onKeyStroke('ArrowRight', () => file.value && go(1))
onKeyStroke('ArrowLeft', () => file.value && go(-1))
</script>

<template>
  <section
    v-if="file"
    class="flex h-full flex-col overflow-hidden border border-line bg-surface"
    :class="overlay ? 'shadow-2xl' : 'rounded-(--radius-card)'"
    :aria-label="file.name"
  >
    <header class="flex shrink-0 items-center gap-2 border-b border-line px-3 py-2.5">
      <FileText class="size-4 shrink-0 text-muted" />
      <div class="min-w-0 flex-1">
        <p class="truncate text-sm font-semibold" :title="file.name">{{ file.name }}</p>
        <p class="truncate text-[11px] text-muted">
          {{ fileSize(file.size) }}<template v-if="file.user"> · {{ file.user }}</template> · {{ format.date(file.at) }}
          <template v-if="filePreview.list.length > 1"> · {{ index + 1 }} / {{ filePreview.list.length }}</template>
        </p>
      </div>
      <template v-if="filePreview.list.length > 1">
        <button
          type="button"
          class="grid size-8 place-items-center rounded-md text-muted hover:bg-surface-muted"
          :aria-label="t('common.previous')"
          @click="go(-1)"
        >
          <ChevronLeft class="size-4 rtl:rotate-180" />
        </button>
        <button
          type="button"
          class="grid size-8 place-items-center rounded-md text-muted hover:bg-surface-muted"
          :aria-label="t('common.next')"
          @click="go(1)"
        >
          <ChevronRight class="size-4 rtl:rotate-180" />
        </button>
      </template>
      <button
        v-if="url"
        type="button"
        class="grid size-8 place-items-center rounded-md text-muted hover:bg-surface-muted"
        :aria-label="t('chatter.open_new_tab')"
        :title="t('chatter.open_new_tab')"
        @click="openTab"
      >
        <ExternalLink class="size-4" />
      </button>
      <button
        type="button"
        class="grid size-8 place-items-center rounded-md text-muted hover:bg-surface-muted"
        :aria-label="t('chatter.download')"
        :title="t('chatter.download')"
        @click="chatterApi.download(file)"
      >
        <Download class="size-4" />
      </button>
      <button
        type="button"
        class="grid size-8 place-items-center rounded-md text-muted hover:bg-surface-muted"
        :aria-label="t('common.close')"
        @click="closePreview"
      >
        <X class="size-4" />
      </button>
    </header>

    <div class="relative min-h-0 flex-1 overflow-auto bg-surface-muted">
      <p v-if="loading" class="py-16 text-center text-sm text-muted">{{ t('common.loading') }}</p>

      <div v-else-if="failed || kind === 'none'" class="flex flex-col items-center gap-3 px-6 py-16 text-center">
        <FileText class="size-10 text-line-strong" />
        <p class="text-sm text-ink-soft">{{ failed ? t('chatter.preview_failed') : t('chatter.no_preview') }}</p>
        <AppButton size="sm" variant="primary" :icon="Download" @click="chatterApi.download(file)">{{ t('chatter.download') }}</AppButton>
      </div>

      <div v-else-if="kind === 'image' && url" class="flex min-h-full items-center justify-center p-4">
        <img :src="url" :alt="file.name" class="max-h-full max-w-full cursor-zoom-in rounded shadow" @click="openTab" />
      </div>

      <iframe v-else-if="kind === 'pdf' && url" :src="url" :title="file.name" class="h-full w-full border-0 bg-white" />

      <pre v-else-if="kind === 'text'" class="m-0 p-4 font-mono text-xs whitespace-pre-wrap" dir="auto">{{ text }}</pre>

      <div v-else-if="kind === 'csv' || kind === 'excel'" class="flex h-full flex-col">
        <div v-if="sheets.length > 1" class="flex shrink-0 gap-1 overflow-x-auto border-b border-line bg-surface px-2 py-1.5">
          <button
            v-for="(s, i) in sheets"
            :key="s.sheet"
            type="button"
            class="rounded-md px-2.5 py-1 text-xs whitespace-nowrap"
            :class="sheet === i ? 'bg-ink text-white' : 'text-ink-soft hover:bg-surface-muted'"
            @click="sheet = i"
          >
            {{ s.sheet }}
          </button>
        </div>
        <div class="min-h-0 flex-1 overflow-auto bg-surface">
          <table class="border-collapse text-xs">
            <tbody>
              <tr v-for="(r, i) in table" :key="i" :class="i === 0 ? 'bg-surface-muted font-semibold' : ''">
                <td class="sticky start-0 border border-line bg-surface-muted px-2 py-1 text-end text-[10px] text-subtle">{{ i + 1 }}</td>
                <td v-for="(c, j) in r" :key="j" class="max-w-64 border border-line px-2 py-1 align-top whitespace-pre-wrap" dir="auto">
                  {{ cell(c) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div v-show="kind === 'word' && !loading && !failed" ref="word" class="docx-host" />
    </div>
  </section>
</template>

<style scoped>
.docx-host :deep(.docx-wrapper) {
  background: transparent;
  padding: 16px;
}
.docx-host :deep(.docx-wrapper > section.docx) {
  margin-bottom: 16px;
  box-shadow: 0 1px 3px rgb(0 0 0 / 0.12);
}
</style>
