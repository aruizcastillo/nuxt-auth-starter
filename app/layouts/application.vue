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

function sessionIsAbsent() {
  const session = liveSession?.value
  return session && !session.isPending && !session.isRefetching
    && (session.error ? session.error.status === 401 : !session.data)
}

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

  watch([error, signingOut], async ([failure, pending]) => {
    if (!pending && failure?.status === 401) await leaveApplication(safeRedirect(route.fullPath))
  }, { immediate: true })

  watch([liveSession, signingOut], async ([session, pending]) => {
    if (session.isPending || session.isRefetching || pending || leavingApplication) return
    if (session.error && session.error.status !== 401) return

    if (sessionIsAbsent()) {
      await leaveApplication(safeRedirect(route.fullPath))
      return
    }

    const id = session.data?.user.id
    if (!id) return
    const changed = accountUserId !== undefined && accountUserId !== id
    accountUserId = id
    if (changed) {
      signOutError.value = false
      clear()
      await refresh()
    }
  }, { immediate: true, flush: 'sync' })
}

async function signOut() {
  if (!liveSession || signingOut.value || leavingApplication) return
  signingOut.value = true
  signOutError.value = false

  try {
    const confirmed = await authClient.signOut().then(
      ({ data, error }) => !error && data?.success === true,
      () => false,
    )
    if (confirmed) {
      await leaveApplication()
      return
    }

    const wasAbsent = sessionIsAbsent()
    await liveSession.value.refetch().catch(() => undefined)
    const session = liveSession.value
    if (sessionIsAbsent() || (wasAbsent && !session.data)) {
      await leaveApplication()
      return
    }

    signOutError.value = true
  }
  finally {
    signingOut.value = false
  }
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
        <p
          class="sr-only"
          role="status"
        >
          {{ signingOut ? $t('account.signingOut') : '' }}
        </p>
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
