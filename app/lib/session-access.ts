import { safeRedirect } from '#shared/utils/safe-redirect'

type SessionSnapshot = {
  isPending: boolean
  isRefetching: boolean
  error: { status?: number } | null
  data: unknown
}

export function sessionStatus(session: SessionSnapshot | undefined) {
  if (!session || session.isPending || session.isRefetching) return 'pending'
  if (session.error) return session.error.status === 401 ? 'guest' : 'error'
  return session.data ? 'authenticated' : 'guest'
}

export function signInLocation(destination: string) {
  return { path: '/sign-in', query: { redirect: safeRedirect(destination) } }
}

export function guestDestination(session: SessionSnapshot | undefined, destination: unknown) {
  if (sessionStatus(session) === 'authenticated') return safeRedirect(destination)
}
