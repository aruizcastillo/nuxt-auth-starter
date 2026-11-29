<script setup lang="ts">
import type { SidebarProps } from '@/components/ui/sidebar'
import { UserRound } from '@lucide/vue'
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from '@/components/ui/sidebar'

const props = withDefaults(defineProps<SidebarProps>(), {
  collapsible: 'icon',
})

const route = useRoute()
const { isMobile, setOpenMobile } = useSidebar()
</script>

<template>
  <Sidebar
    v-bind="props"
    :mobile-title="$t('navigation.main')"
    :mobile-description="$t('navigation.sidebarDescription')"
    :mobile-close-label="$t('navigation.closeSidebar')"
  >
    <SidebarHeader>
      <div class="flex h-8 min-w-0 items-center gap-2 px-1">
        <AppLogo
          class="h-auto w-6 shrink-0"
          aria-hidden="true"
        />
        <span class="truncate text-sm font-semibold group-data-[collapsible=icon]:sr-only">
          {{ $t('app.name') }}
        </span>
      </div>
    </SidebarHeader>

    <SidebarContent>
      <nav :aria-label="$t('navigation.main')">
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  as-child
                  :is-active="route.name === 'account'"
                  :tooltip="isMobile ? undefined : $t('navigation.account')"
                >
                  <NuxtLink
                    to="/account"
                    :aria-label="$t('navigation.account')"
                    @click="setOpenMobile(false)"
                  >
                    <UserRound aria-hidden="true" />
                    <span class="group-data-[collapsible=icon]:hidden">
                      {{ $t('navigation.account') }}
                    </span>
                  </NuxtLink>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </nav>
    </SidebarContent>
    <SidebarRail
      v-if="!isMobile"
      :aria-label="$t('navigation.toggleSidebar')"
      :title="$t('navigation.toggleSidebar')"
    />
  </Sidebar>
</template>
