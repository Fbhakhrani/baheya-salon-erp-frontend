import { computed, reactive, ref, type Ref } from 'vue'
import type { BranchInput } from '@/modules/branches/api'
import type { AddressPart, Branch, BranchSetup } from '@/types/api'

export const ADDRESS: AddressPart[] = ['street', 'building_number', 'district', 'city', 'postal_code', 'additional_number']

/**
 * A branch's seller details for e-invoicing: for each of the VAT number, CR number, legal name and
 * national address, the company's, or the branch's own. Changing the registration of a branch
 * already signing invoices needs onboarding again.
 */
export function useBranchSeller(setup: Ref<BranchSetup | null>) {
  const own = reactive({ legal_name: false, vat_number: false, cr_number: false, address: false })
  const seller = reactive({
    legal_name_en: '',
    legal_name_ar: '',
    vat_number: '',
    cr_number: '',
    address: Object.fromEntries(ADDRESS.map((p) => [p, ''])) as Record<AddressPart, string>,
  })
  const company = ref<Branch['company_seller'] | null>(null)
  const loadedSeller = ref({ vat: '', cr: '' })

  /** Takes the seller details of a branch as loaded. */
  function fill(loaded: Branch): void {
    company.value = loaded.company_seller ?? null
    Object.assign(seller, {
      legal_name_en: loaded.legal_name_en ?? '',
      legal_name_ar: loaded.legal_name_ar ?? '',
      vat_number: loaded.vat_number ?? '',
      cr_number: loaded.cr_number ?? '',
    })
    for (const p of ADDRESS) seller.address[p] = loaded.national_address?.[p] ?? ''
    own.legal_name = !!(loaded.legal_name_en || loaded.legal_name_ar)
    own.vat_number = !!loaded.vat_number
    own.cr_number = !!loaded.cr_number
    own.address = ADDRESS.some((p) => loaded.national_address?.[p])
    loadedSeller.value = { vat: loaded.vat_number ?? '', cr: loaded.cr_number ?? '' }
  }

  /** The seller fields to send: null wherever the branch uses the company's. */
  function input(): Partial<BranchInput> {
    const address = Object.fromEntries(ADDRESS.map((p) => [p, seller.address[p].trim() || null]))
    return {
      legal_name_en: own.legal_name ? seller.legal_name_en.trim() || null : null,
      legal_name_ar: own.legal_name ? seller.legal_name_ar.trim() || null : null,
      vat_number: own.vat_number ? seller.vat_number.trim() || null : null,
      cr_number: own.cr_number ? seller.cr_number.trim() || null : null,
      national_address: own.address ? address : null,
    }
  }

  /** After saving: the registration as it now is. */
  function saved(): void {
    loadedSeller.value = { vat: own.vat_number ? seller.vat_number : '', cr: own.cr_number ? seller.cr_number : '' }
  }

  const reonboard = computed(
    () =>
      !!setup.value?.zatca &&
      ((own.vat_number ? seller.vat_number : '') !== loadedSeller.value.vat ||
        (own.cr_number ? seller.cr_number : '') !== loadedSeller.value.cr),
  )
  const companyAddress = computed(() =>
    ADDRESS.map((p) => company.value?.address?.[p])
      .filter(Boolean)
      .join('، '),
  )

  return { own, seller, company, fill, input, saved, reonboard, companyAddress }
}

export type BranchSeller = ReturnType<typeof useBranchSeller>
