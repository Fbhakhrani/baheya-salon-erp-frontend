<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue'
import { posApi } from '@/modules/pos/api'
import InvoiceReceipt from '@/modules/pos/components/InvoiceReceipt.vue'
import type { Invoice } from '@/types/api'

/** The receipt alone, sized for 80 mm till printers, printed as soon as it opens. */
const props = defineProps<{ id: string }>()
const invoice = ref<Invoice | null>(null)

onMounted(async () => {
  invoice.value = await posApi.invoice(props.id)
  await nextTick()
  // Give the QR image a moment to render before printing.
  window.setTimeout(() => window.print(), 400)
})
</script>

<template>
  <main class="receipt-page bg-white p-3">
    <InvoiceReceipt v-if="invoice" :invoice="invoice" />
  </main>
</template>

<style>
@media print {
  @page {
    size: 80mm auto;
    margin: 3mm;
  }
  .receipt-page {
    padding: 0;
  }
}
</style>
