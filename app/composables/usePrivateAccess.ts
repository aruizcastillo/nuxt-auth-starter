import { authClient } from '~/lib/auth-client'
import { hasSessionMiddleware, sessionStatus, signInLocation } from '~/lib/session-access'

type SignOutAttempt = {
  operationId: symbol
  phase: 'requesting' | 'confirming'
}

export function usePrivateAccess() {
  const session = useClientSession()
  const nuxtApp = useNuxtApp()
  const router = useRouter()
  const status = computed(() => sessionStatus(session?.value))
  const user = computed(() => session?.value.data?.user)
  const activeSignOut = shallowRef<SignOutAttempt>()
  const signingOut = computed(() => activeSignOut.value !== undefined)
  const signOutError = ref<'rejected' | 'uncertain'>()
  const pendingNavigation = shallowRef<symbol>()
  const leaving = computed(() => pendingNavigation.value !== undefined)

  onScopeDispose(() => {
    activeSignOut.value = undefined
    pendingNavigation.value = undefined
  })

  watch(() => user.value?.id, (userId) => {
    // An absent session can complete a pending sign-out.
    if (!userId) return
    activeSignOut.value = undefined
    signOutError.value = undefined
    pendingNavigation.value = undefined
  }, { flush: 'sync' })

  async function redirectToSignIn(destination?: string, reloadDocument = false) {
    if (leaving.value) return
    const navigationId = Symbol()
    pendingNavigation.value = navigationId
    await nextTick()
    if (pendingNavigation.value !== navigationId) return
    await nuxtApp.runWithContext(() => navigateTo(destination ? signInLocation(destination) : '/sign-in', {
      replace: true,
      external: reloadDocument,
    }))
  }

  watch([status, activeSignOut, router.currentRoute], ([state, attempt, route]) => {
    if (state === 'guest') {
      if (attempt || signOutError.value === 'uncertain') {
        activeSignOut.value = undefined
        return redirectToSignIn()
      }
      if (!hasSessionMiddleware(route.meta.middleware, 'auth')) return
      return redirectToSignIn(route.fullPath)
    }

    if (attempt?.phase !== 'confirming' || state === 'pending') return

    signOutError.value = state === 'authenticated' ? 'rejected' : 'uncertain'
    activeSignOut.value = undefined
  }, { immediate: true })

  async function refetch() {
    await session?.value.refetch()
  }

  async function signOut() {
    if (!user.value || status.value === 'guest' || signingOut.value || leaving.value) return
    const operationId = Symbol()
    activeSignOut.value = { operationId, phase: 'requesting' }

    if (signOutError.value !== 'uncertain') {
      signOutError.value = undefined
      const result = await authClient.signOut({ fetchOptions: { retry: 0 } }).catch(() => undefined)
      if (activeSignOut.value?.operationId !== operationId) return

      if (!result?.error && result?.data?.success === true) {
        // The native refresh can still expose the previous identity after sign-out succeeds.
        activeSignOut.value = undefined
        return redirectToSignIn(undefined, true)
      }
      if (result?.error?.status && result.error.status >= 400 && result.error.status < 500) {
        signOutError.value = 'rejected'
        activeSignOut.value = undefined
        return
      }
    }

    await refetch().catch(() => undefined)
    // A replacement native read can still be active after this promise resolves.
    if (activeSignOut.value?.operationId === operationId) activeSignOut.value = { operationId, phase: 'confirming' }
  }

  return { user, status, refetch, signingOut, signOutError, leaving, signOut }
}
