import { http } from '@/app/http'
import type { Company, ZatcaDevice, ZatcaDocument, ZatcaStatus } from '@/modules/zatca/types'

export const zatcaApi = {
  async status(): Promise<ZatcaStatus> {
    const { data } = await http.get<{ data: ZatcaStatus }>('/zatca')
    return data.data
  },
  async onboard(branchId: string, otp: string): Promise<ZatcaDevice> {
    const { data } = await http.post<ZatcaDevice>(`/zatca/branches/${branchId}/onboard`, { otp })
    return data
  },
  async document(invoiceId: string): Promise<ZatcaDocument | null> {
    const { data } = await http.get<{ data: ZatcaDocument | null }>(`/invoices/${invoiceId}/zatca`)
    return data.data
  },
  async report(invoiceId: string): Promise<ZatcaDocument> {
    const { data } = await http.post<ZatcaDocument>(`/invoices/${invoiceId}/zatca/report`)
    return data
  },
  /** Saves the signed XML through the browser. */
  async downloadXml(invoiceId: string, fileName: string): Promise<void> {
    const { data } = await http.get<Blob>(`/invoices/${invoiceId}/zatca/xml`, { responseType: 'blob' })
    const url = URL.createObjectURL(data)
    const link = document.createElement('a')
    link.href = url
    link.download = `${fileName}.xml`
    link.click()
    URL.revokeObjectURL(url)
  },
  async company(): Promise<Company | null> {
    const { data } = await http.get<{ data: Company[] }>('/companies')
    return data.data[0] ?? null
  },
  async saveCompany(id: string, input: Partial<Company>): Promise<Company> {
    const { data } = await http.patch<Company>(`/companies/${id}`, input)
    return data
  },
}
