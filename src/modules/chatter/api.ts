import { reactive } from 'vue'
import { http } from '@/app/http'
import { download } from '@/modules/people/api'

export type ActivityType = 'todo' | 'call' | 'meeting' | 'email' | 'document' | 'follow_up'
export const ACTIVITY_TYPES: ActivityType[] = ['todo', 'call', 'meeting', 'email', 'document', 'follow_up']

export interface Person {
  id: string
  name: string
}

export interface ChatterFile {
  id: string
  name: string
  mime: string | null
  size: number
  at: string | null
  user: string | null
  can_delete: boolean
}

export interface FieldChange {
  field: string
  label: string
  old: string | null
  new: string | null
}

export interface ChatterItem {
  id: string
  kind: 'change' | 'note' | 'file' | 'activity_done' | 'activity_cancelled'
  at: string | null
  user: Person | null
  /** Changes: created | updated | deleted, and the record shown alongside (a document, a contract…). */
  event?: 'created' | 'updated' | 'deleted' | 'restored'
  subject?: { label: string; name: string | null } | null
  changes?: FieldChange[]
  body?: string | null
  meta?: { type: ActivityType; summary: string; note: string | null; due_on: string } | null
  mentions?: Person[]
  attachments?: ChatterFile[]
  can_delete?: boolean
}

export interface Activity {
  id: string
  type: ActivityType
  summary: string
  note: string | null
  due_on: string
  assignee: { id: string; name: string | null }
  creator: Person | null
  can_edit: boolean
}

export interface ChatterFeed {
  record: { type: string; label: string; name: string }
  items: ChatterItem[]
  activities: Activity[]
  attachments: ChatterFile[]
}

export interface ActivityInput {
  type: ActivityType
  summary: string
  note?: string | null
  assigned_to: string
  due_on: string
}

export interface MyActivity extends Omit<Activity, 'creator' | 'can_edit'> {
  creator: string | null
  record: { type: string; id: string; label: string; name: string }
}

export interface Notice {
  id: string
  kind: 'mention' | 'activity' | 'alert'
  title: string
  /** A page to open, for alerts about a list rather than one record. */
  link: string | null
  body: string | null
  at: string
  read: boolean
  actor: string | null
  record: { type: string; id: string }
}

export const chatterApi = {
  async feed(type: string, id: string): Promise<ChatterFeed> {
    return (await http.get<ChatterFeed>(`/chatter/${type}/${id}`)).data
  },
  async note(type: string, id: string, body: string, files: File[], mentions: string[]): Promise<ChatterItem> {
    const form = new FormData()
    if (body.trim()) form.append('body', body)
    files.forEach((f) => form.append('files[]', f))
    mentions.forEach((m) => form.append('mentions[]', m))
    return (await http.post<ChatterItem>(`/chatter/${type}/${id}/notes`, form)).data
  },
  async attach(type: string, id: string, files: File[]): Promise<ChatterFile[]> {
    const form = new FormData()
    files.forEach((f) => form.append('files[]', f))
    return (await http.post<ChatterFile[]>(`/chatter/${type}/${id}/attachments`, form)).data
  },
  /** The file itself, typed by its extension so the browser can show it. */
  async blob(file: ChatterFile): Promise<Blob> {
    const res = await http.get<Blob>(`/chatter/attachments/${file.id}`, { responseType: 'blob' })
    return new Blob([res.data], { type: MIME[extension(file.name)] ?? res.data.type ?? 'application/octet-stream' })
  },
  download(file: ChatterFile): Promise<void> {
    return download(`/chatter/attachments/${file.id}`, {}, file.name)
  },
  async removeFile(id: string): Promise<void> {
    await http.delete(`/chatter/attachments/${id}`)
  },
  async removeNote(id: string): Promise<void> {
    await http.delete(`/chatter/messages/${id}`)
  },
  async schedule(type: string, id: string, input: ActivityInput): Promise<Activity> {
    return (await http.post<Activity>(`/chatter/${type}/${id}/activities`, input)).data
  },
  async updateActivity(id: string, input: Partial<ActivityInput>): Promise<Activity> {
    return (await http.patch<Activity>(`/chatter/activities/${id}`, input)).data
  },
  async done(id: string, feedback: string): Promise<void> {
    await http.post(`/chatter/activities/${id}/done`, { feedback: feedback || null })
  },
  async cancel(id: string): Promise<void> {
    await http.delete(`/chatter/activities/${id}`)
  },
  async users(q = ''): Promise<(Person & { email: string })[]> {
    return (await http.get<{ data: (Person & { email: string })[] }>('/chatter/users', { params: { q } })).data.data
  },
  async activities(params: {
    scope?: string
    when?: string
  }): Promise<{ counts: Record<'overdue' | 'today' | 'planned', number>; data: MyActivity[] }> {
    return (await http.get('/activities', { params })).data
  },
  async notifications(): Promise<{ unread: number; activities_due: number; data: Notice[] }> {
    return (await http.get('/notifications')).data
  },
  async read(ids?: string[]): Promise<void> {
    await http.post('/notifications/read', ids ? { ids } : {})
  },
}

/** Pages that show a record, by its chatter type; other records open in the side panel. */
export const RECORD_ROUTES: Record<string, string> = {
  client: 'clients.show',
  service: 'services.edit',
  staff: 'staff.edit',
  shift: 'shift',
  journal: 'accounting.journal',
  bill: 'accounting.bill',
  gift_card: 'gift-card',
  invoice: 'invoice',
  package: 'offers.packages.edit',
  deal: 'offers.deals.edit',
  voucher: 'offers.vouchers.edit',
  user: 'users.edit',
  role: 'roles.edit',
  product: 'inventory.products.edit',
  stock_document: 'inventory.operations.show',
  branch: 'branches.edit',
  employee: 'people.employee',
  separation: 'people.settlement',
  payroll_run: 'people.payroll.run',
}

/** The side panel that shows the chatter of a record without a page of its own. */
export const chatterPanel = reactive<{ open: boolean; type: string; id: string; title: string }>({
  open: false,
  type: '',
  id: '',
  title: '',
})

export function openChatter(type: string, id: string, title = ''): void {
  Object.assign(chatterPanel, { open: true, type, id, title })
}

/** "120 KB", "1.4 MB". */
export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

const MIME: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  txt: 'text/plain',
  csv: 'text/csv',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
}

export function extension(name: string): string {
  return (name.split('.').pop() ?? '').toLowerCase()
}

export type PreviewKind = 'image' | 'pdf' | 'text' | 'csv' | 'word' | 'excel' | 'none'

/** How a file can be shown in the browser; Word and Excel are drawn here, older formats are not. */
export function previewKind(name: string): PreviewKind {
  const ext = extension(name)
  if (['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext)) return 'image'
  if (ext === 'pdf') return 'pdf'
  if (ext === 'txt') return 'text'
  if (ext === 'csv') return 'csv'
  if (ext === 'docx') return 'word'
  if (ext === 'xlsx') return 'excel'
  return 'none'
}

/** The file open in the preview pane, and the record's other files to page through. */
export const filePreview = reactive<{ file: ChatterFile | null; list: ChatterFile[] }>({ file: null, list: [] })

export function openPreview(file: ChatterFile, list: ChatterFile[] = [file]): void {
  filePreview.list = list.some((f) => f.id === file.id) ? list : [file, ...list]
  filePreview.file = file
}

export function closePreview(): void {
  filePreview.file = null
}
