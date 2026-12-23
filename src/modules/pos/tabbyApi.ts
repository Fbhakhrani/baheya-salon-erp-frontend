import { http } from '@/app/http'

/** A Tabby payment at the till: the link texted to the client and where it stands. */
export interface TillTabby {
  id: string
  status: 'sent' | 'paid' | 'rejected' | 'expired' | 'cancelled'
  amount: string
  phone: string
  payment_id: string | null
  /** Tabby's payment page while the link is open: shown as a QR code the client can scan. */
  web_url: string | null
  message: string | null
  used: boolean
}

const ready = new Map<string, boolean>()

/** Whether the branch has Tabby keys, so the till sends the link itself. */
export async function tabbyReady(branchId: string): Promise<boolean> {
  if (!ready.has(branchId)) {
    const { data } = await http.get<{ data: { ready: boolean } }>('/pos/tabby/ready', { params: { branch_id: branchId } })
    ready.set(branchId, data.data.ready)
  }
  return ready.get(branchId)!
}

export async function sendTabby(body: {
  branch_id: string
  amount: number
  phone: string
  client_id?: string | null
  draft_id?: string | null
}): Promise<TillTabby> {
  const { data } = await http.post<{ data: TillTabby }>('/pos/tabby', body)
  return data.data
}

export async function checkTabby(id: string): Promise<TillTabby> {
  const { data } = await http.get<{ data: TillTabby }>(`/pos/tabby/${id}`)
  return data.data
}

export async function resendTabby(id: string): Promise<TillTabby> {
  const { data } = await http.post<{ data: TillTabby }>(`/pos/tabby/${id}/resend`)
  return data.data
}

export async function cancelTabby(id: string): Promise<TillTabby> {
  const { data } = await http.post<{ data: TillTabby }>(`/pos/tabby/${id}/cancel`)
  return data.data
}

/** The Tabby link already sent for this sale (open or paid), when it is reopened from Unfinished. */
export async function tabbyForSale(draftId: string, branchId: string): Promise<TillTabby | null> {
  const { data } = await http.get<{ data: TillTabby | null }>(`/pos/tabby/sale/${draftId}`, { params: { branch_id: branchId } })
  return data.data
}

/** Links already sent at the branch for this amount, open or paid and not used on a sale yet. */
export async function openTabbyLinks(branchId: string, amount: number): Promise<TillTabby[]> {
  const { data } = await http.get<{ data: TillTabby[] }>('/pos/tabby/open', { params: { branch_id: branchId, amount } })
  return data.data
}
