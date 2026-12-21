<script setup lang="ts">
import { SidebarTrigger } from '@/components/ui/sidebar'

defineProps<{ sidebar?: boolean }>()
</script>

<template>
  <header
    :class="sidebar ? 'flex h-16 shrink-0 items-center border-b px-4 md:px-6' : ''"
  >
    <SidebarTrigger v-if="sidebar">
      {{ $t('navigation.toggleSidebar') }}
    </SidebarTrigger>
    <UiPageContainer
      v-else
      size="wide"
    >
      <AppLogo
        :aria-label="$t('app.name')"
        role="img"
        width="40px"
        height="auto"
      />
    </UiPageContainer>
  </header>
</template>
