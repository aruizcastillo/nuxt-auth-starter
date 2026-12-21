import type { RouteMeta } from 'vue-router'
import { safeRedirect } from '#shared/utils/safe-redirect'

type SessionSnapshot = {
  isPending: boolean
  isRefetching: boolean
  error: { status?: number } | null
  data: unknown
}

export function hasSessionMiddleware(middleware: RouteMeta['middleware'], name: 'auth' | 'guest') {
  return Array.isArray(middleware) ? middleware.includes(name) : middleware === name
}

export function sessionStatus(session: SessionSnapshot) {
  if (session.isPending || session.isRefetching) return 'pending'
  if (session.error) return session.error.status === 401 ? 'guest' : 'error'
  return session.data ? 'authenticated' : 'guest'
}

export function signInLocation(destination: string) {
  const redirect = safeRedirect(destination)
  return redirect === '/' ? '/sign-in' : { path: '/sign-in', query: { redirect } }
}

export function guestDestination(session: SessionSnapshot, destination: unknown) {
  if (sessionStatus(session) === 'authenticated') return safeRedirect(destination)
}
