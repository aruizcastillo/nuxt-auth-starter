import { sessionStatus, signInLocation } from '~/lib/session-access'

export default defineNuxtRouteMiddleware((to) => {
  if (sessionStatus(useClientSession()?.value) === 'guest') {
    return navigateTo(signInLocation(to.fullPath), { replace: true })
  }
})
