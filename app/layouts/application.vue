<script setup lang="ts">
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar'

const sidebarPreference = useCookie<boolean | null | undefined>('sidebar_state', {
  maxAge: 60 * 60 * 24 * 7,
  sameSite: 'lax',
})
</script>

<template>
  <SidebarProvider
    :open="sidebarPreference !== false"
    @update:open="sidebarPreference = $event"
  >
    <AppSidebar />
    <SidebarInset class="min-w-0">
      <header class="flex h-16 shrink-0 items-center border-b px-4 md:px-6">
        <SidebarTrigger>{{ $t('navigation.toggleSidebar') }}</SidebarTrigger>
      </header>
      <div class="flex flex-1 flex-col py-8 md:py-16">
        <slot />
      </div>
    </SidebarInset>
  </SidebarProvider>
</template>
