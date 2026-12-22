<script setup lang="ts">
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-vue-next'
import { computed } from 'vue'

/**
 * A column heading that sorts its table: first click ascending, then descending. `sort` is the
 * table's current order, as the server takes it: `total` or `-total`.
 */
const sort = defineModel<string>('sort', { required: true })
const props = defineProps<{ by: string; label: string }>()

const state = computed(() => (sort.value === props.by ? 'asc' : sort.value === `-${props.by}` ? 'desc' : null))
const icon = computed(() => (state.value === 'asc' ? ArrowUp : state.value === 'desc' ? ArrowDown : ArrowUpDown))

function toggle(): void {
  sort.value = state.value === 'asc' ? `-${props.by}` : props.by
}
</script>

<template>
  <button
    type="button"
    class="group inline-flex items-center gap-1 font-[inherit] whitespace-nowrap hover:text-ink"
    :class="state ? 'text-ink' : ''"
    :aria-label="label"
    :aria-pressed="!!state"
    :data-sort="state ?? undefined"
    :data-by="by"
    @click="toggle"
  >
    {{ label }}
    <component
      :is="icon"
      class="size-3.5 shrink-0"
      :class="state ? '' : 'opacity-0 group-hover:opacity-50 group-focus-visible:opacity-50'"
    />
  </button>
</template>
