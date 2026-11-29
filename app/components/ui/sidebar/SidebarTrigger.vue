<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { PanelLeft } from '@lucide/vue'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { useSidebar } from './utils'

const props = defineProps<{
  class?: HTMLAttributes['class']
}>()

const { isMobile, open, openMobile, toggleSidebar } = useSidebar()
</script>

<template>
  <Button
    data-sidebar="trigger"
    data-slot="sidebar-trigger"
    type="button"
    variant="ghost"
    size="icon"
    :aria-expanded="isMobile ? openMobile : open"
    :aria-haspopup="isMobile ? 'dialog' : undefined"
    :class="cn('h-7 w-7', props.class)"
    @click="toggleSidebar"
  >
    <PanelLeft aria-hidden="true" />
    <span class="sr-only"><slot>Toggle Sidebar</slot></span>
  </Button>
</template>
