import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useLocalName } from '@/composables/useLocalName'
import type { useCart } from '@/modules/pos/cart'
import type { ClientPackage, Package, PosCatalog } from '@/types/api'

/**
 * Packages in the cart: selling sessions and memberships, a bundle as its own lines, and paying
 * for a service with a session of the client's own package, or taking that session off again.
 * onBundle is told when a bundle's lines are in, so its sessions can be booked one by one.
 */
export function usePackageLines(cart: ReturnType<typeof useCart>, catalog: () => PosCatalog | null, onBundle: (bundleKey: string) => void) {
  const { t } = useI18n()
  const local = useLocalName()

  /**
   * A bundle goes into the cart as its own lines: each session of a service a line of its own (so
   * each can have its own beautician, and for a booking its own day and time), and its products.
   */
  function addBundle(p: Package): void {
    const bundleKey = `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
    const tag = { bundleId: p.id, bundleKey, bundleName: { name_en: p.name_en, name_ar: p.name_ar } }
    for (const item of p.items ?? []) {
      if (item.service_id) {
        const s = catalog()?.services.find((c) => c.id === item.service_id)
        for (let n = 0; n < item.quantity; n++) {
          cart.add({
            kind: 'service',
            name_en: s?.name_en ?? item.name_en ?? '',
            name_ar: s?.name_ar ?? item.name_ar,
            unitPrice: Number(s?.price ?? item.price ?? 0),
            staffId: null,
            staffIds: s?.staff_ids ?? [],
            serviceId: item.service_id,
            ...tag,
          })
        }
      } else if (item.product_id) {
        const product = catalog()?.products.find((c) => c.id === item.product_id)
        cart.add({
          kind: 'product',
          name_en: product?.name_en ?? item.name_en ?? '',
          name_ar: product?.name_ar ?? item.name_ar,
          unitPrice: Number(product?.price ?? item.price ?? 0),
          staffId: null,
          staffIds: [],
          productId: item.product_id,
          quantity: item.quantity,
          ...(product ? { onHand: Number(product.on_hand) } : {}),
          ...tag,
        })
      }
    }
    onBundle(bundleKey)
  }

  function addPackage(p: Package): void {
    if (p.kind === 'bundle') {
      addBundle(p)
      return
    }
    const items = (p.items ?? []).map((i) => `${local({ name_en: i.name_en ?? '', name_ar: i.name_ar })} ×${i.quantity}`).join(', ')
    cart.add({
      kind: 'package',
      name_en: p.name_en,
      name_ar: p.name_ar,
      unitPrice: Number(p.price),
      staffId: null,
      staffIds: [],
      packageId: p.id,
      note: [
        items,
        p.discount_percent
          ? t('offers.member_discount', { percent: Number(p.discount_percent), on: t(`offers.applies.${p.discount_applies ?? 'all'}`) })
          : '',
      ]
        .filter(Boolean)
        .join(' · '),
    })
  }

  const usedPackageItems = computed(() => {
    const used: Record<string, number> = {}
    for (const l of cart.state.lines) if (l.clientPackageItemId) used[l.clientPackageItemId] = (used[l.clientPackageItemId] ?? 0) + 1
    return used
  })

  /** A session from the client's package: it pays for a matching service in the cart, or adds one. */
  function usePackageItem(owned: ClientPackage, item: NonNullable<ClientPackage['items']>[number]): void {
    const target = cart.state.lines.find(
      (l) =>
        l.kind === 'service' &&
        !l.giftCardItemId &&
        !l.clientPackageItemId &&
        (l.serviceId === item.service_id || l.bookedServiceId === item.service_id),
    )
    if (target) {
      target.clientPackageItemId = item.id
      target.packageName = local(owned)
      return
    }
    const service = catalog()?.services.find((s) => s.id === item.service_id)
    cart.add({
      kind: 'service',
      name_en: item.service?.name_en ?? service?.name_en ?? '',
      name_ar: item.service?.name_ar ?? service?.name_ar ?? null,
      unitPrice: Number(service?.price ?? item.unit_value),
      staffId: null,
      staffIds: service?.staff_ids ?? [],
      serviceId: item.service_id,
      clientPackageItemId: item.id,
      packageName: local(owned),
    })
  }

  function releasePackage(key: number): void {
    const line = cart.state.lines.find((l) => l.key === key)
    if (line) {
      delete line.clientPackageItemId
      delete line.packageName
    }
  }

  return { addPackage, usedPackageItems, usePackageItem, releasePackage }
}
