<script setup lang="ts">
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar'

const sidebarPreference = useCookie<boolean | null | undefined>('sidebar_state', {
  maxAge: 60 * 60 * 24 * 7,
  sameSite: 'lax',
})

const { user, status, refetch, signingOut, signOutError, leaving, signOut } = usePrivateAccess()
</script>

<template>
  <SidebarProvider
    v-if="user && status !== 'guest' && !leaving"
    :open="sidebarPreference !== false"
    @update:open="sidebarPreference = $event"
  >
    <AppSidebar
      :user="user"
      :signing-out="signingOut"
      @sign-out="signOut"
    />
    <SidebarInset class="min-w-0">
      <header class="flex h-16 shrink-0 items-center border-b px-4 md:px-6">
        <SidebarTrigger>{{ $t('navigation.toggleSidebar') }}</SidebarTrigger>
      </header>
      <div class="flex flex-1 flex-col py-8 md:py-16">
        <p
          class="sr-only"
          role="status"
        >
          {{ signingOut ? $t('account.signingOut') : '' }}
        </p>
        <UiPageContainer
          v-if="signOutError || status === 'error'"
          size="narrow"
          class="mb-4"
        >
          <p role="alert">
            {{ $t(signOutError === 'uncertain' || status !== 'error' ? 'account.signOutError' : 'auth.errors.sessionLookup') }}
          </p>
          <div v-if="signOutError === 'uncertain' || status === 'error'">
            <UiButton
              type="button"
              :disabled="signingOut"
              @click="signOutError === 'uncertain' ? signOut() : refetch()"
            >
              {{ $t('common.retry') }}
            </UiButton>
          </div>
        </UiPageContainer>
        <slot />
      </div>
    </SidebarInset>
  </SidebarProvider>
  <UiPageContainer
    v-else
    size="narrow"
    class="py-8 md:py-16"
  >
    <template v-if="status === 'error' && !leaving">
      <p role="alert">
        {{ $t('auth.errors.sessionLookup') }}
      </p>
      <div>
        <UiButton
          type="button"
          @click="refetch()"
        >
          {{ $t('common.retry') }}
        </UiButton>
      </div>
    </template>
    <p
      v-else
      role="status"
    >
      {{ $t(signingOut ? 'account.signingOut' : 'auth.sessionLoading') }}
    </p>
  </UiPageContainer>
</template>
