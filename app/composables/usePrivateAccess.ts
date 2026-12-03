import { authClient } from '~/lib/auth-client'
import { hasSessionMiddleware, sessionStatus, signInLocation } from '~/lib/session-access'

export function usePrivateAccess() {
  const session = useClientSession()
  const nuxtApp = useNuxtApp()
  const router = useRouter()
  const status = computed(() => sessionStatus(session?.value))
  const user = computed(() => session?.value.data?.user)
  const signingOut = ref(false)
  const signOutError = ref<'rejected' | 'uncertain'>()
  const leaving = ref(false)
  let disposed = false

  onScopeDispose(() => {
    disposed = true
  })

  watch(() => user.value?.id, (id) => {
    if (id) signOutError.value = undefined
  })

  async function leave(destination?: string, confirmedSignOut = false) {
    if (leaving.value) return
    leaving.value = true
    await nextTick()
    await nuxtApp.runWithContext(() => navigateTo(destination ? signInLocation(destination) : '/sign-in', {
      replace: true,
      external: confirmedSignOut,
    }))
  }

  watch([status, signingOut, router.currentRoute], ([state, pending, route]) => {
    if (state !== 'guest' || pending || !hasSessionMiddleware(route.meta.middleware, 'auth')) return
    return leave(signOutError.value === 'uncertain' ? undefined : route.fullPath)
  }, { immediate: true })

  async function refetch() {
    await session?.value.refetch()
  }

  async function confirmSignOut(userId: string) {
    await refetch().catch(() => undefined)
    if (disposed || (user.value && user.value.id !== userId)) return

    if (status.value === 'guest') await leave()
    else signOutError.value = status.value === 'authenticated' ? 'rejected' : 'uncertain'
  }

  async function signOut() {
    const userId = user.value?.id
    if (!userId || signingOut.value || leaving.value) return
    signingOut.value = true

    try {
      if (signOutError.value === 'uncertain') {
        await confirmSignOut(userId)
        return
      }

      signOutError.value = undefined
      const result = await authClient.signOut({ fetchOptions: { retry: 0 } }).catch(() => undefined)
      if (disposed || (user.value && user.value.id !== userId)) return

      if (!result?.error && result?.data?.success === true) {
        // The native refresh can still expose the previous identity after sign-out succeeds.
        await leave(undefined, true)
      }
      else if (result?.error?.status && result.error.status >= 400 && result.error.status < 500) {
        signOutError.value = 'rejected'
      }
      else {
        await confirmSignOut(userId)
      }
    }
    finally {
      signingOut.value = false
    }
  }

  return { user, status, refetch, signingOut, signOutError, leaving, signOut }
}
