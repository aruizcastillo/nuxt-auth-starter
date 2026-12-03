import { sessionStatus, signInLocation } from '~/lib/session-access'

export default defineNuxtRouteMiddleware((to) => {
  if (sessionStatus(useBrowserSession()?.value) === 'guest') {
    return navigateTo(signInLocation(to.fullPath), { replace: true })
  }
})
