<script setup lang="ts">
import { Building2, CalendarClock, CalendarPlus, HeartHandshake, MoreHorizontal, UserRound, UserRoundCog } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import AppButton from '@/components/ui/AppButton.vue'
import { useFloatingMenu } from '@/composables/useFloatingMenu'
import { useLocalName } from '@/composables/useLocalName'
import type { DeskLine, DeskVisit } from '@/types/api'

/** What may be done with the visit from its menu. */
export interface DeskVisitRights {
  staff: boolean
  move: boolean
  moveBranch: boolean
  client: boolean
  noShow: boolean
  cancel: boolean
  bookWalkIn: boolean
  compensate: boolean
}

/**
 * A desk row's "more" menu: per service, give it to another beautician or move it; move the visit
 * to another branch or client; mark a no-show or cancel. A paid visit is refunded, not cancelled.
 */
defineProps<{ visit: DeskVisit; can: DeskVisitRights; paid: boolean }>()

const emit = defineEmits<{
  staff: [line: DeskLine]
  move: [line: DeskLine]
  branch: [line: DeskLine]
  client: []
  'no-show': []
  cancel: []
  book: []
  compensate: []
}>()

const { t } = useI18n()
const local = useLocalName()
const { openId, style, toggle, close } = useFloatingMenu()

function pick(action: 'staff' | 'move' | 'branch', line: DeskLine): void
function pick(action: 'client' | 'no-show' | 'cancel' | 'book' | 'compensate'): void
function pick(action: string, line?: DeskLine): void {
  close()
  if (action === 'book') emit('book')
  else if (action === 'compensate') emit('compensate')
  else if (action === 'staff') emit('staff', line!)
  else if (action === 'move') emit('move', line!)
  else if (action === 'branch') emit('branch', line!)
  else if (action === 'client') emit('client')
  else if (action === 'no-show') emit('no-show')
  else emit('cancel')
}
</script>

<template>
  <div v-if="can.staff || can.move || can.moveBranch || can.client || can.cancel || can.bookWalkIn || can.compensate" class="relative">
    <AppButton
      size="sm"
      variant="ghost"
      :icon="MoreHorizontal"
      :aria-label="t('desk.more')"
      :aria-expanded="openId === visit.id"
      aria-haspopup="menu"
      @click="toggle(visit.id, $event)"
    />
    <Teleport to="body">
      <div v-if="openId === visit.id" class="fixed inset-0 z-40" @click="close" />
      <div
        v-if="openId === visit.id"
        class="fixed z-50 max-h-[70vh] overflow-y-auto rounded-lg border border-line bg-surface py-1 text-sm shadow-lg"
        :style="style"
        role="menu"
        @keydown.esc="close"
      >
        <!-- Per service: who does it and when; with several services, under each one's name. -->
        <template v-for="line in can.staff || can.move ? visit.lines : []" :key="`l-${line.id}`">
          <p
            v-if="visit.lines.length > 1"
            class="truncate border-t border-line px-3 pt-2 pb-1 text-[11px] font-semibold text-muted first:border-t-0"
          >
            {{ local(line.service) }}
          </p>
          <button
            v-if="can.staff"
            type="button"
            role="menuitem"
            class="flex w-full items-center gap-2 px-3 py-2 text-start hover:bg-surface-muted"
            @click="pick('staff', line)"
          >
            <UserRoundCog class="size-4 text-muted" />{{ line.staff ? t('desk.change_staff') : t('desk.choose_staff') }}
          </button>
          <button
            v-if="can.move"
            type="button"
            role="menuitem"
            class="flex w-full items-center gap-2 px-3 py-2 text-start hover:bg-surface-muted"
            @click="pick('move', line)"
          >
            <CalendarClock class="size-4 text-muted" />{{ t('desk.reschedule') }}
          </button>
        </template>
        <div v-if="visit.lines.length > 1 && (can.staff || can.move)" class="border-t border-line" />
        <button
          v-if="can.bookWalkIn"
          type="button"
          role="menuitem"
          data-test="desk-book-walk-in"
          class="flex w-full items-center gap-2 px-3 py-2 text-start hover:bg-surface-muted"
          @click="pick('book')"
        >
          <CalendarPlus class="size-4 text-muted" />{{ t('desk.book_walk_in.menu') }}
        </button>
        <button
          v-if="can.moveBranch"
          type="button"
          role="menuitem"
          class="flex w-full items-center gap-2 px-3 py-2 text-start hover:bg-surface-muted"
          @click="pick('branch', visit.lines[0]!)"
        >
          <Building2 class="size-4 text-muted" />{{ t('bookings.branch_move.menu') }}
        </button>
        <button
          v-if="can.client"
          type="button"
          role="menuitem"
          class="flex w-full items-center gap-2 px-3 py-2 text-start hover:bg-surface-muted"
          @click="pick('client')"
        >
          <UserRound class="size-4 text-muted" />{{ t('desk.change_client') }}
        </button>
        <button
          v-if="can.compensate"
          type="button"
          role="menuitem"
          data-test="desk-compensate"
          class="flex w-full items-center gap-2 px-3 py-2 text-start hover:bg-surface-muted"
          @click="pick('compensate')"
        >
          <HeartHandshake class="size-4 text-muted" />{{ t('desk.compensate.menu') }}
        </button>
        <button
          v-if="can.noShow"
          type="button"
          role="menuitem"
          class="flex w-full items-center gap-2 px-3 py-2 text-start hover:bg-surface-muted"
          @click="pick('no-show')"
        >
          {{ t('bookings.actions.no_show') }}
        </button>
        <button
          v-if="can.cancel"
          type="button"
          role="menuitem"
          class="flex w-full items-center gap-2 px-3 py-2 text-start text-danger hover:bg-danger-soft"
          @click="pick('cancel')"
        >
          {{ t('desk.cancel') }}
        </button>
        <p
          v-if="paid && ['waiting', 'booked', 'confirmed', 'arrived'].includes(visit.status)"
          class="border-t border-line px-3 py-2 text-xs text-muted"
        >
          {{ t('desk.paid_cancel_hint') }}
        </p>
      </div>
    </Teleport>
  </div>
</template>
