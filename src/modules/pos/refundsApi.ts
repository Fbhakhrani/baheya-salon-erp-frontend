import { http } from '@/app/http'
import type { Invoice } from '@/types/api'

export type RefundRequestStatus = 'pending' | 'approved' | 'rejected' | 'cancelled' | 'completed'

/** A cashier's request to refund an invoice, for a manager to approve. */
export interface RefundRequest {
  id: string
  code: string
  invoice_id: string
  branch_id: string
  lines: { line_id: string; quantity: number | string | null }[] | null
  reason: string
  refund_to: 'original' | 'cash' | 'wallet'
  amount: string
  status: RefundRequestStatus
  decision_note: string | null
  requested_at: string
  decided_at: string | null
  completed_at: string | null
  invoice: { id: string; code: string; total: string; issued_at: string; client: string | null; client_ar: string | null }
  branch: { id: string; code: string; name_en: string; name_ar: string | null }
  requested_by: string | null
  decided_by: string | null
  completed_by: string | null
  credit_note: { id: string; code: string } | null
  can_decide: boolean
  can_complete: boolean
  can_cancel: boolean
}

export interface RefundRequestList {
  data: RefundRequest[]
  counts: { pending: number; approved: number }
  /** Refunds a cashier asks for up to this amount need no approval. */
  limit: string
}

export const refundsApi = {
  async list(params: { status?: string; branch_id?: string; invoice_id?: string; mine?: boolean } = {}): Promise<RefundRequestList> {
    const { data } = await http.get<RefundRequestList>('/refund-requests', { params })
    return data
  },
  /** Refunded at once when small enough (or asked by a manager); otherwise sent for approval. */
  async ask(
    invoiceId: string,
    reason: string,
    refundTo: 'original' | 'cash' | 'wallet',
    lines?: { line_id: string; quantity: number }[],
  ): Promise<{ request: RefundRequest; credit_note: Invoice | null }> {
    const { data } = await http.post<{ request: RefundRequest; credit_note: Invoice | null }>(`/invoices/${invoiceId}/refund-requests`, {
      reason,
      refund_to: refundTo,
      lines,
    })
    return data
  },
  async decide(id: string, decision: 'approve' | 'reject', note?: string | null): Promise<RefundRequest> {
    const { data } = await http.post<RefundRequest>(`/refund-requests/${id}/decide`, { decision, note })
    return data
  },
  async complete(id: string): Promise<{ request: RefundRequest; credit_note: Invoice }> {
    const { data } = await http.post<{ request: RefundRequest; credit_note: Invoice }>(`/refund-requests/${id}/complete`)
    return data
  },
  async cancel(id: string): Promise<RefundRequest> {
    const { data } = await http.post<RefundRequest>(`/refund-requests/${id}/cancel`)
    return data
  },
}
