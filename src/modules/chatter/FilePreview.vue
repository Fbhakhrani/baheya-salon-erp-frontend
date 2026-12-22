<script setup lang="ts">
import { onKeyStroke } from '@vueuse/core'
import { ChevronLeft, ChevronRight, Download, FileText, X } from 'lucide-vue-next'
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

const url = ref<string | null>(null)
const text = ref('')
const rows = shallowRef<(string | number | boolean | Date | null)[][]>([])
const sheets = shallowRef<{ sheet: string; data: (string | number | boolean | Date | null)[][] }[]>([])
const sheet = ref(0)
const loading = ref(false)
const failed = ref(false)
const word = useTemplateRef<HTMLDivElement>('word')
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const body = useTemplateRef<HTMLDivElement>('body')

// PDFs: the page alone, one at a time, fitted to the pane.
type PdfDoc = { numPages: number; getPage: (n: number) => Promise<PdfPage>; destroy: () => Promise<void> }
type PdfPage = {
  getViewport: (o: { scale: number }) => { width: number; height: number }
  render: (o: { canvas: HTMLCanvasElement; viewport: { width: number; height: number } }) => { promise: Promise<void> }
}
const pdf = shallowRef<PdfDoc | null>(null)
const page = ref(1)
const pages = ref(0)

async function openPdf(blob: Blob): Promise<void> {
  const lib = await import('pdfjs-dist')
  if (!lib.GlobalWorkerOptions.workerPort) {
    const { default: PdfWorker } = await import('pdfjs-dist/build/pdf.worker.min.mjs?worker')
    lib.GlobalWorkerOptions.workerPort = new PdfWorker()
  }
  pdf.value = (await lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise) as unknown as PdfDoc
  pages.value = pdf.value.numPages
  page.value = 1
}

async function drawPage(): Promise<void> {
  const doc = pdf.value
  await nextTick()
  if (!doc || !canvas.value || !body.value) return
  const p = await doc.getPage(page.value)
  const base = p.getViewport({ scale: 1 })
  const width = Math.max(200, body.value.clientWidth - 32)
  const ratio = window.devicePixelRatio || 1
  const viewport = p.getViewport({ scale: (width / base.width) * ratio })
  canvas.value.width = viewport.width
  canvas.value.height = viewport.height
  canvas.value.style.width = `${viewport.width / ratio}px`
  await p.render({ canvas: canvas.value, viewport }).promise
}

// Draw once the page is on screen (after the loading message), and on every page turn.
watch([pdf, page, loading], () => {
  if (!loading.value) void drawPage()
})

function turn(step: number): void {
  page.value = Math.min(pages.value, Math.max(1, page.value + step))
}

function release(): void {
  if (url.value) URL.revokeObjectURL(url.value)
  url.value = null
  void pdf.value?.destroy()
  pdf.value = null
  pages.value = 0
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
    if (k === 'image') url.value = URL.createObjectURL(blob)
    else if (k === 'pdf') await openPdf(blob)
    else if (k === 'text') text.value = (await blob.text()).slice(0, 500_000)
    else if (k === 'csv') rows.value = parseCsv(await blob.text())
    else if (k === 'excel') {
      const { default: readXlsxFile } = await import('read-excel-file/browser')
      sheets.value = (await readXlsxFile(blob)).map((s) => ({ sheet: s.sheet, data: s.data.slice(0, 2000) }))
    } else if (k === 'word') {
      const [{ renderAsync }, { default: DOMPurify }] = await Promise.all([import('docx-preview'), import('dompurify')])
      // Rendered off the page, then cleaned: an uploaded file must not run anything here.
      const draft = document.createElement('div')
      await renderAsync(blob, draft, undefined, { inWrapper: true, ignoreLastRenderedPageBreak: true, useBase64URL: true })
      loading.value = false
      await nextTick()
      if (word.value) {
        word.value.innerHTML = DOMPurify.sanitize(draft.innerHTML, {
          ADD_TAGS: ['style'],
          FORCE_BODY: true,
          FORBID_TAGS: ['form', 'input', 'button'],
        })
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

onKeyStroke('PageDown', () => pdf.value && turn(1))
onKeyStroke('PageUp', () => pdf.value && turn(-1))

onKeyStroke('Escape', () => {
  if (file.value) closePreview()
})
onKeyStroke('ArrowRight', () => pdf.value && turn(1))
onKeyStroke('ArrowLeft', () => pdf.value && turn(-1))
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
        </p>
      </div>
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

    <div ref="body" class="relative min-h-0 flex-1 overflow-auto bg-surface-muted">
      <p v-if="loading" class="py-16 text-center text-sm text-muted">{{ t('common.loading') }}</p>

      <div v-else-if="failed || kind === 'none'" class="flex flex-col items-center gap-3 px-6 py-16 text-center">
        <FileText class="size-10 text-line-strong" />
        <p class="text-sm text-ink-soft">{{ failed ? t('chatter.preview_failed') : t('chatter.no_preview') }}</p>
        <AppButton size="sm" variant="primary" :icon="Download" @click="chatterApi.download(file)">{{ t('chatter.download') }}</AppButton>
      </div>

      <div v-else-if="kind === 'image' && url" class="flex min-h-full items-center justify-center p-4">
        <img :src="url" :alt="file.name" class="max-h-full max-w-full rounded shadow" />
      </div>

      <div v-else-if="kind === 'pdf' && pdf" class="flex justify-center p-4">
        <canvas ref="canvas" class="bg-white shadow" :aria-label="file.name" />
      </div>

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

    <footer v-if="kind === 'pdf' && pages > 0" class="flex shrink-0 items-center justify-center gap-2 border-t border-line px-3 py-2">
      <button
        type="button"
        class="grid size-8 place-items-center rounded-md text-ink-soft hover:bg-surface-muted disabled:opacity-40"
        :disabled="page <= 1"
        :aria-label="t('chatter.previous_page')"
        @click="turn(-1)"
      >
        <ChevronLeft class="size-4 rtl:rotate-180" />
      </button>
      <span class="min-w-24 text-center text-sm tabular-nums">{{ t('chatter.page_of', { page, pages }) }}</span>
      <button
        type="button"
        class="grid size-8 place-items-center rounded-md text-ink-soft hover:bg-surface-muted disabled:opacity-40"
        :disabled="page >= pages"
        :aria-label="t('chatter.next_page')"
        @click="turn(1)"
      >
        <ChevronRight class="size-4 rtl:rotate-180" />
      </button>
    </footer>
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
