<script setup lang="ts">
import { onClickOutside, useIntervalFn } from '@vueuse/core'
import { AtSign, Bell, BellRing, CalendarClock } from 'lucide-vue-next'
import { onMounted, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { useFormat } from '@/composables/useFormat'
import { RECORD_ROUTES, chatterApi, openChatter, type Notice } from './api'

/** The bell: mentions and activities given to the signed-in user, and what is due today. */
const { t } = useI18n()
const router = useRouter()
const format = useFormat()

const open = ref(false)
const unread = ref(0)
const due = ref(0)
const list = ref<Notice[]>([])
const root = useTemplateRef('root')
onClickOutside(root, () => (open.value = false))

async function load(): Promise<void> {
  try {
    const res = await chatterApi.notifications()
    unread.value = res.unread
    due.value = res.activities_due
    list.value = res.data
  } catch {
    // Signed out or offline: try again on the next tick.
  }
}

onMounted(load)
useIntervalFn(() => void load(), 60_000)

async function toggle(): Promise<void> {
  open.value = !open.value
  if (open.value) await load()
}

async function go(n: Notice): Promise<void> {
  open.value = false
  if (!n.read) {
    await chatterApi.read([n.id])
    void load()
  }
  const name = RECORD_ROUTES[n.record.type]
  if (n.link) await router.push(n.link)
  else if (name) await router.push({ name, params: { id: n.record.id }, hash: n.kind === 'alert' ? '' : '#chatter' })
  else openChatter(n.record.type, n.record.id, n.title)
}

async function readAll(): Promise<void> {
  await chatterApi.read()
  await load()
}
</script>

<template>
  <div ref="root" class="relative">
    <button
      type="button"
      class="relative grid size-9 place-items-center rounded-lg hover:bg-surface-muted"
      :aria-label="t('chatter.notifications')"
      :aria-expanded="open"
      @click="toggle"
    >
      <Bell class="size-5" />
      <span
        v-if="unread + due > 0"
        class="absolute -end-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-brand px-1 text-[10px] font-semibold text-white"
        >{{ unread + due > 99 ? '99+' : unread + due }}</span
      >
    </button>
    <div
      v-if="open"
      class="absolute end-0 top-12 z-40 w-[22rem] max-w-[calc(100vw-2rem)] rounded-xl border border-line bg-surface shadow-lg"
    >
      <header class="flex items-center justify-between border-b border-line px-4 py-2.5">
        <p class="text-sm font-semibold">{{ t('chatter.notifications') }}</p>
        <button v-if="unread" type="button" class="text-xs text-info hover:underline" @click="readAll">
          {{ t('chatter.mark_all_read') }}
        </button>
      </header>
      <RouterLink
        :to="{ name: 'activities' }"
        class="flex items-center gap-2 border-b border-line px-4 py-2.5 text-sm hover:bg-surface-muted"
        @click="open = false"
      >
        <CalendarClock class="size-4 text-muted" />
        <span class="flex-1">{{ t('chatter.my_activities') }}</span>
        <span v-if="due" class="rounded-full bg-danger-soft px-2 py-0.5 text-xs font-medium text-danger">{{
          t('chatter.due_now', { n: due })
        }}</span>
      </RouterLink>
      <ul class="max-h-96 overflow-y-auto">
        <li v-if="!list.length" class="px-4 py-6 text-center text-sm text-muted">{{ t('chatter.no_notifications') }}</li>
        <li v-for="n in list" :key="n.id">
          <button
            type="button"
            class="flex w-full gap-3 px-4 py-2.5 text-start hover:bg-surface-muted"
            :class="n.read ? '' : 'bg-info-soft/40'"
            @click="go(n)"
          >
            <BellRing v-if="n.kind === 'alert'" class="mt-0.5 size-4 shrink-0 text-brand" />
            <AtSign v-else-if="n.kind === 'mention'" class="mt-0.5 size-4 shrink-0 text-info" />
            <CalendarClock v-else class="mt-0.5 size-4 shrink-0 text-warning" />
            <span class="min-w-0 flex-1">
              <span v-if="n.kind === 'alert'" class="block text-sm font-medium">{{ n.title }}</span>
              <template v-else>
                <span class="block text-sm">
                  <span class="font-medium">{{ n.actor }}</span>
                  {{ n.kind === 'mention' ? t('chatter.mentioned_you') : t('chatter.gave_you_activity') }}
                </span>
                <span class="block truncate text-xs font-medium text-ink-soft">{{ n.title }}</span>
              </template>
              <span v-if="n.body" class="block truncate text-xs text-muted">{{ n.body }}</span>
              <span class="block text-[11px] text-subtle">{{ format.relative(n.at) }}</span>
            </span>
            <span v-if="!n.read" class="mt-1.5 size-2 shrink-0 rounded-full bg-info" />
          </button>
        </li>
      </ul>
    </div>
  </div>
</template>
