import { authClient } from '~/lib/auth-client'
import { hasSessionMiddleware, sessionStatus, signInLocation } from '~/lib/session-access'

export function usePrivateAccess() {
  const session = useClientSession()
  const nuxtApp = useNuxtApp()
  const router = useRouter()
  const status = computed(() => sessionStatus(session?.value))
  const user = computed(() => session?.value.data?.user)
  const activeSignOut = shallowRef<{ id: symbol, confirming: boolean }>()
  const signingOut = computed(() => activeSignOut.value !== undefined)
  const signOutError = ref<'rejected' | 'uncertain'>()
  const departure = shallowRef<symbol>()
  const leaving = computed(() => departure.value !== undefined)

  onScopeDispose(() => {
    activeSignOut.value = undefined
    departure.value = undefined
  })

  watch(() => user.value?.id, (id) => {
    // An absent session can complete a pending sign-out.
    if (!id) return
    activeSignOut.value = undefined
    signOutError.value = undefined
    departure.value = undefined
  }, { flush: 'sync' })

  async function leave(destination?: string, confirmedSignOut = false) {
    if (leaving.value) return
    const navigation = Symbol()
    departure.value = navigation
    await nextTick()
    if (departure.value !== navigation) return
    await nuxtApp.runWithContext(() => navigateTo(destination ? signInLocation(destination) : '/sign-in', {
      replace: true,
      external: confirmedSignOut,
    }))
  }

  watch([status, activeSignOut, router.currentRoute], ([state, attempt, route]) => {
    if (state === 'guest') {
      if (attempt || signOutError.value === 'uncertain') {
        activeSignOut.value = undefined
        return leave()
      }
      if (hasSessionMiddleware(route.meta.middleware, 'auth')) return leave(route.fullPath)
    }

    if (attempt?.confirming && state !== 'pending') {
      signOutError.value = state === 'authenticated' ? 'rejected' : 'uncertain'
      activeSignOut.value = undefined
    }
  }, { immediate: true })

  async function refetch() {
    await session?.value.refetch()
  }

  async function signOut() {
    if (!user.value || status.value === 'guest' || signingOut.value || leaving.value) return
    const id = Symbol()
    activeSignOut.value = { id, confirming: false }

    if (signOutError.value !== 'uncertain') {
      signOutError.value = undefined
      const result = await authClient.signOut({ fetchOptions: { retry: 0 } }).catch(() => undefined)
      if (activeSignOut.value?.id !== id) return

      if (!result?.error && result?.data?.success === true) {
        // The native refresh can still expose the previous identity after sign-out succeeds.
        activeSignOut.value = undefined
        return leave(undefined, true)
      }
      if (result?.error?.status && result.error.status >= 400 && result.error.status < 500) {
        signOutError.value = 'rejected'
        activeSignOut.value = undefined
        return
      }
    }

    await refetch().catch(() => undefined)
    // A replacement native read can still be active after this promise resolves.
    if (activeSignOut.value?.id === id) activeSignOut.value = { id, confirming: true }
  }

  return { user, status, refetch, signingOut, signOutError, leaving, signOut }
}
