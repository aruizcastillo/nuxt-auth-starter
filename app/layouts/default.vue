<script setup lang="ts">
import { useLocalStorage } from '@vueuse/core'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'

const sidebarPreference = useLocalStorage('sidebar_state', true)

const { user, status, refetch, signingOut, signOutError, leaving, signOut } = usePrivateAccess()
</script>

<template>
  <SidebarProvider
    v-if="user && status !== 'guest' && !leaving"
    v-model:open="sidebarPreference"
  >
    <AppSidebar
      :user="user"
      :signing-out="signingOut"
      @sign-out="signOut"
    />
    <SidebarInset class="min-w-0">
      <AppHeader sidebar />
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
      <AppFooter class="self-center p-6" />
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
