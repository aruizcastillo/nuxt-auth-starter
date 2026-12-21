<script setup lang="ts">
import type { SidebarProps } from '@/components/ui/sidebar'
import { UserRound } from '@lucide/vue'
import { reactiveOmit } from '@vueuse/core'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from '@/components/ui/sidebar'

const props = withDefaults(defineProps<SidebarProps & {
  user?: { name: string, email: string }
  signingOut?: boolean
}>(), {
  collapsible: 'icon',
})

const emit = defineEmits<{ signOut: [] }>()
const sidebarProps = reactiveOmit(props, 'user', 'signingOut')
const route = useRoute()
const { isMobile, setOpenMobile } = useSidebar()

function signOut() {
  setOpenMobile(false)
  emit('signOut')
}
</script>

<template>
  <Sidebar
    v-bind="sidebarProps"
    :mobile-title="$t('navigation.main')"
    :mobile-description="$t('navigation.sidebarDescription')"
    :mobile-close-label="$t('navigation.closeSidebar')"
  >
    <SidebarHeader :class="{ 'pr-12': isMobile }">
      <NuxtLink
        to="/"
        class="flex h-8 min-w-0 items-center gap-2 px-1"
        :aria-label="$t('navigation.home')"
        @click="setOpenMobile(false)"
      >
        <AppLogo
          class="h-auto w-6 shrink-0"
          aria-hidden="true"
        />
        <span class="truncate text-sm font-semibold group-data-[collapsible=icon]:sr-only">
          {{ $t('app.name') }}
        </span>
      </NuxtLink>
    </SidebarHeader>

    <SidebarContent>
      <nav :aria-label="$t('navigation.main')">
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  as-child
                  :is-active="route.path === '/account'"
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
    <SidebarFooter v-if="user">
      <SidebarMenu>
        <SidebarMenuItem>
          <UserMenu
            :user="user"
            :side="isMobile ? 'bottom' : 'right'"
            :signing-out="signingOut"
            @account-select="setOpenMobile(false)"
            @sign-out="signOut"
          />
        </SidebarMenuItem>
      </SidebarMenu>
    </SidebarFooter>
    <SidebarRail
      v-if="!isMobile"
      :aria-label="$t('navigation.toggleSidebar')"
      :title="$t('navigation.toggleSidebar')"
    />
  </Sidebar>
</template>
