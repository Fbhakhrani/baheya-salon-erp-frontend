<script setup lang="ts">
import { BarChart3, CalendarDays, Package, ReceiptText, Scissors, Star, Users, Wallet } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'

/**
 * The sign-in page's moving picture of the system: today's bookings, sales, a receipt and the
 * team floating in depth, with the modules orbiting behind them. Decorative only; it holds still
 * for people who ask their device for less motion.
 */
const { t } = useI18n()

const modules = [CalendarDays, Scissors, ReceiptText, Users, Package, BarChart3, Wallet, Star]
const bookings = [
  { time: '10:00', key: 'haircut', width: 'w-20' },
  { time: '11:30', key: 'facial', width: 'w-28' },
  { time: '13:00', key: 'manicure', width: 'w-16' },
  { time: '15:30', key: 'hammam', width: 'w-24' },
] as const
const bars = [38, 62, 48, 80, 56, 92, 70]
const team = ['NA', 'RM', 'SH', 'LF']
/** A fixed pattern standing for the receipt's e-invoice QR code. */
const qr = [1, 0, 1, 1, 0, 1, 0, 1, 1, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1, 0, 0, 1, 1, 1, 1]
</script>

<template>
  <div class="scene" aria-hidden="true">
    <div class="floor" />
    <div class="glow" />

    <div class="stage">
      <!-- The modules, orbiting. -->
      <div class="orbit">
        <span v-for="(icon, i) in modules" :key="i" class="orbit-item" :style="{ '--i': i, '--n': modules.length }">
          <span class="orbit-face"><component :is="icon" class="size-5" /></span>
        </span>
      </div>

      <!-- Today's bookings. -->
      <div class="card card-bookings float" style="--delay: 0s">
        <p class="card-title"><CalendarDays class="size-4" />{{ t('auth.scene.today') }}</p>
        <ul class="mt-3 space-y-2">
          <li v-for="b in bookings" :key="b.time" class="flex items-center gap-2 text-[11px]">
            <span class="w-9 text-white/60 tabular-nums" dir="ltr">{{ b.time }}</span>
            <span class="slot" :class="b.width">{{ t(`auth.scene.${b.key}`) }}</span>
          </li>
        </ul>
      </div>

      <!-- Sales this week. -->
      <div class="card card-sales float" style="--delay: -2s">
        <p class="card-title"><BarChart3 class="size-4" />{{ t('auth.scene.sales') }}</p>
        <div class="mt-3 flex h-20 items-end gap-1.5">
          <span v-for="(h, i) in bars" :key="i" class="bar" :style="{ '--h': `${h}%`, '--d': `${i * 0.15}s` }" />
        </div>
        <p class="mt-2 text-[11px] text-white/70">
          <bdi dir="ltr" class="font-semibold text-white">+18%</bdi> {{ t('auth.scene.vs_last_week') }}
        </p>
      </div>

      <!-- A receipt with its e-invoice QR. -->
      <div class="card card-receipt float" style="--delay: -4s">
        <p class="card-title"><ReceiptText class="size-4" />{{ t('auth.scene.receipt') }}</p>
        <div class="mt-3 space-y-1.5"><span class="line w-full" /><span class="line w-4/5" /><span class="line w-3/5" /></div>
        <div class="mt-3 flex items-end justify-between">
          <span class="text-[11px] text-white/70">{{ t('auth.scene.vat') }}</span>
          <span class="qr">
            <span v-for="(on, i) in qr" :key="i" :class="on ? 'bg-white' : 'bg-transparent'" />
          </span>
        </div>
      </div>

      <!-- The team on shift. -->
      <div class="card card-team float" style="--delay: -6s">
        <p class="card-title"><Users class="size-4" />{{ t('auth.scene.on_shift') }}</p>
        <div class="mt-3 flex items-center gap-1.5">
          <span v-for="initials in team" :key="initials" class="avatar">{{ initials }}</span>
          <span class="text-[11px] text-white/70" dir="ltr">+8</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.scene {
  position: relative;
  height: 440px;
  perspective: 1400px;
}

/* A grid floor running into the distance, and a soft light behind the stage. */
.floor {
  position: absolute;
  inset: auto -40% -30% -40%;
  height: 70%;
  background-image:
    linear-gradient(rgb(255 255 255 / 0.12) 1px, transparent 1px), linear-gradient(90deg, rgb(255 255 255 / 0.12) 1px, transparent 1px);
  background-size: 48px 48px;
  transform: rotateX(72deg);
  transform-origin: top;
  mask-image: linear-gradient(to bottom, black, transparent 85%);
  animation: floor 6s linear infinite;
}
.glow {
  position: absolute;
  inset: 15% 20%;
  border-radius: 9999px;
  background: radial-gradient(closest-side, rgb(255 255 255 / 0.22), transparent);
  filter: blur(20px);
  animation: breathe 8s ease-in-out infinite;
}

.stage {
  position: absolute;
  inset: 0;
  transform-style: preserve-3d;
  transform: rotateX(12deg) rotateY(-16deg);
  animation: sway 18s ease-in-out infinite;
}

.orbit {
  position: absolute;
  left: 50%;
  top: 50%;
  transform-style: preserve-3d;
  animation: spin 28s linear infinite;
}
.orbit-item {
  position: absolute;
  width: 44px;
  height: 44px;
  margin: -22px;
  transform-style: preserve-3d;
  /* Placed around the ring, then turned back so each tile faces forward. */
  transform: rotateY(calc(360deg / var(--n) * var(--i))) translateZ(190px) rotateY(calc(-360deg / var(--n) * var(--i)));
}
.orbit-face {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  border-radius: 14px;
  color: white;
  background: rgb(255 255 255 / 0.16);
  border: 1px solid rgb(255 255 255 / 0.32);
  backdrop-filter: blur(6px);
  /* Turns against the ring's spin, so the tiles keep facing forward as they orbit. */
  animation: spin 28s linear infinite reverse;
}

.card {
  position: absolute;
  padding: 14px 16px;
  border-radius: 18px;
  color: white;
  background: linear-gradient(145deg, rgb(255 255 255 / 0.22), rgb(255 255 255 / 0.08));
  border: 1px solid rgb(255 255 255 / 0.32);
  box-shadow: 0 30px 60px -20px rgb(0 0 0 / 0.35);
  backdrop-filter: blur(10px);
}
.card-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 600;
}
.card-bookings {
  inset-inline-start: 4%;
  top: 6%;
  width: 230px;
  --z: 120px;
}
.card-sales {
  inset-inline-end: 4%;
  top: 2%;
  width: 210px;
  --z: 60px;
}
.card-receipt {
  inset-inline-end: 10%;
  bottom: 6%;
  width: 190px;
  --z: 150px;
}
.card-team {
  inset-inline-start: 12%;
  bottom: 10%;
  width: 180px;
  --z: 80px;
}
.float {
  transform: translateZ(var(--z));
  animation: float 8s ease-in-out infinite;
  animation-delay: var(--delay);
}

.slot {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 9999px;
  background: rgb(255 255 255 / 0.2);
  white-space: nowrap;
}
.bar {
  flex: 1;
  height: var(--h);
  border-radius: 4px 4px 2px 2px;
  background: linear-gradient(to top, rgb(255 255 255 / 0.45), rgb(255 255 255 / 0.95));
  transform-origin: bottom;
  animation: grow 3.2s ease-in-out infinite;
  animation-delay: var(--d);
}
.line {
  display: block;
  height: 6px;
  border-radius: 9999px;
  background: rgb(255 255 255 / 0.35);
}
.qr {
  display: grid;
  grid-template-columns: repeat(5, 6px);
  gap: 1px;
  padding: 3px;
  border-radius: 4px;
  background: rgb(0 0 0 / 0.25);
}
.qr > span {
  width: 6px;
  height: 6px;
}
.avatar {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 9999px;
  font-size: 10px;
  font-weight: 600;
  background: rgb(255 255 255 / 0.25);
  border: 2px solid rgb(255 255 255 / 0.6);
}

@keyframes float {
  50% {
    transform: translateZ(var(--z)) translateY(-14px) rotateX(4deg);
  }
}
@keyframes spin {
  to {
    transform: rotateY(360deg);
  }
}
@keyframes sway {
  50% {
    transform: rotateX(8deg) rotateY(-6deg);
  }
}
@keyframes grow {
  50% {
    transform: scaleY(0.55);
  }
}
@keyframes floor {
  to {
    background-position: 0 48px;
  }
}
@keyframes breathe {
  50% {
    opacity: 0.6;
    transform: scale(1.08);
  }
}

@media (prefers-reduced-motion: reduce) {
  .floor,
  .glow,
  .stage,
  .orbit,
  .orbit-face,
  .float,
  .bar {
    animation: none;
  }
}
</style>
