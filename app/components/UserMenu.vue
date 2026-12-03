<script setup lang="ts">
import {
  UserRound,
  ChevronsUpDown,
  LogOut,
} from '@lucide/vue'

import {
  Avatar,
  AvatarFallback,
} from '@/components/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { sidebarMenuButtonVariants } from '@/components/ui/sidebar'
import { cn } from '@/lib/utils'

const props = withDefaults(defineProps<{
  user: { name: string, email: string }
  signingOut?: boolean
  side?: 'bottom' | 'right'
}>(), {
  side: 'right',
})

const emit = defineEmits<{
  accountSelect: []
  signOut: []
}>()

const initial = computed(() => Array.from((props.user.name.trim() || props.user.email).toUpperCase())[0])
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger
      :aria-label="$t('navigation.userMenu', { user: user.name.trim() || user.email })"
      :class="cn(sidebarMenuButtonVariants({ size: 'lg' }), 'data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground')"
    >
      <Avatar
        class="size-8 rounded-lg"
        aria-hidden="true"
      >
        <AvatarFallback class="rounded-lg">
          {{ initial }}
        </AvatarFallback>
      </Avatar>
      <span class="grid min-w-0 flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
        <span class="truncate font-medium">{{ user.name }}</span>
        <span class="truncate text-xs">{{ user.email }}</span>
      </span>
      <ChevronsUpDown
        class="ml-auto size-4 group-data-[collapsible=icon]:hidden"
        aria-hidden="true"
      />
    </DropdownMenuTrigger>
    <DropdownMenuContent
      class="w-(--reka-dropdown-menu-trigger-width) min-w-56 rounded-lg"
      :side="side"
      align="end"
      :side-offset="4"
    >
      <DropdownMenuLabel class="p-0 font-normal">
        <div class="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
          <Avatar
            class="size-8 rounded-lg"
            aria-hidden="true"
          >
            <AvatarFallback class="rounded-lg">
              {{ initial }}
            </AvatarFallback>
          </Avatar>
          <div class="grid min-w-0 flex-1 text-left text-sm leading-tight">
            <span class="truncate font-semibold">{{ user.name }}</span>
            <span class="truncate text-xs">{{ user.email }}</span>
          </div>
        </div>
      </DropdownMenuLabel>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuItem
          as-child
          @select="emit('accountSelect')"
        >
          <NuxtLink to="/app/account">
            <UserRound aria-hidden="true" />
            {{ $t('navigation.account') }}
          </NuxtLink>
        </DropdownMenuItem>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuItem
          :disabled="signingOut"
          @select="emit('signOut')"
        >
          <LogOut aria-hidden="true" />
          {{ $t(signingOut ? 'account.signingOut' : 'account.signOut') }}
        </DropdownMenuItem>
      </DropdownMenuGroup>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
