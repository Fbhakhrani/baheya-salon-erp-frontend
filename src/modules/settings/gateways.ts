import { http } from '@/app/http'

export type Provider = 'tabby' | 'aps'

export interface GatewayField {
  set: boolean
  /** Shown only for fields that are not secret. */
  value: string | null
  /** The last characters of a secret, e.g. ••••f46. */
  hint: string | null
}

export interface Gateway {
  provider: Provider
  /** settings: keys saved here; server: keys from the server's own setup; none: no keys. */
  source: 'settings' | 'server' | 'none'
  is_active: boolean
  test_mode: boolean
  ready: boolean
  fields: Record<string, GatewayField>
  keys_changed_at: string | null
  updated_by: string | null
}

export interface GatewayBranch {
  id: string
  code: string
  app_code: string
  name_en: string
  name_ar: string
  is_active: boolean
  gateways: Record<Provider, Gateway>
}

export type FieldRules = Record<Provider, Record<string, { secret: boolean; required: boolean }>>

export async function loadGateways(): Promise<{ branches: GatewayBranch[]; fields: FieldRules }> {
  const { data } = await http.get<{ data: { branches: GatewayBranch[]; fields: FieldRules } }>('/payment-gateways')
  return data.data
}

export async function saveGateway(
  branchId: string,
  provider: Provider,
  body: { password: string; is_active: boolean; test_mode: boolean; credentials: Record<string, string> },
): Promise<Gateway> {
  const { data } = await http.put<{ data: Gateway }>(`/payment-gateways/${branchId}/${provider}`, body)
  return data.data
}

export async function removeGateway(branchId: string, provider: Provider, password: string): Promise<Gateway> {
  const { data } = await http.delete<{ data: Gateway }>(`/payment-gateways/${branchId}/${provider}`, { data: { password } })
  return data.data
}

export async function testGateway(branchId: string, provider: Provider): Promise<{ ok: boolean; message: string }> {
  const { data } = await http.post<{ data: { ok: boolean; message: string } }>(`/payment-gateways/${branchId}/${provider}/test`)
  return data.data
}
