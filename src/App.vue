<script setup lang="ts">
import AskHost from '@/components/ui/AskHost.vue'
import ToastHost from '@/components/ui/ToastHost.vue'
</script>

<template>
  <RouterView />
  <ToastHost />
  <AskHost />
</template>
