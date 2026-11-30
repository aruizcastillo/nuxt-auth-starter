<script setup lang="ts">
import { safeRedirect } from '#shared/utils/safe-redirect'
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar'
import { authClient } from '~/lib/auth-client'

const sidebarPreference = useCookie<boolean | null | undefined>('sidebar_state', {
  maxAge: 60 * 60 * 24 * 7,
  sameSite: 'lax',
})

const nuxtApp = useNuxtApp()
const route = useRoute()
// The native Vue store mounts Better Auth's cross-tab and focus listeners.
const liveSession = import.meta.client ? authClient.useSession() : undefined
const { data, error, refresh, clear } = await useCurrentAccount()
const user = computed(() => data.value && 'user' in data.value ? data.value.user : undefined)
const signingOut = ref(false)
const signOutError = ref(false)
let leavingApplication = false

async function leaveApplication(redirect?: string) {
  if (leavingApplication) return
  leavingApplication = true
  clear()

  await nuxtApp.runWithContext(() => {
    clearNavigationSession()
    return navigateTo({
      path: '/sign-in',
      query: redirect ? { redirect } : {},
    }, { replace: true })
  })
}

if (import.meta.server && error.value?.status === 401) {
  await leaveApplication(safeRedirect(route.fullPath))
}

if (liveSession) {
  // A failed account read can empty the shared data before the session changes.
  let accountUserId = user.value?.id
  watch(() => user.value?.id, (id) => {
    if (id) accountUserId = id
  }, { flush: 'sync' })

  watch(error, async (failure) => {
    if (failure?.status === 401) await leaveApplication(safeRedirect(route.fullPath))
  }, { immediate: true })

  watch(liveSession, async (session) => {
    if (session.isPending || session.isRefetching || signingOut.value || leavingApplication) return
    if (session.error && session.error.status !== 401) return

    if (!session.data) {
      await leaveApplication(safeRedirect(route.fullPath))
      return
    }

    const id = session.data.user.id
    const changed = accountUserId && accountUserId !== id
    accountUserId = id
    if (changed) {
      clear()
      await refresh()
    }
  }, { immediate: true, flush: 'sync' })
}

async function signOut() {
  if (signingOut.value || leavingApplication) return
  signingOut.value = true
  signOutError.value = false

  try {
    const { error } = await authClient.signOut()
    if (error) {
      signOutError.value = true
      return
    }
  }
  catch {
    signOutError.value = true
    return
  }
  finally {
    signingOut.value = false
  }

  await leaveApplication()
}
</script>

<template>
  <SidebarProvider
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
        <UiPageContainer
          v-if="signOutError"
          size="narrow"
          class="mb-4"
        >
          <p role="alert">
            {{ $t('account.signOutError') }}
          </p>
        </UiPageContainer>
        <slot />
      </div>
    </SidebarInset>
  </SidebarProvider>
</template>
