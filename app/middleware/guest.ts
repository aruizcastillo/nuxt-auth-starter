import { guestDestination } from '~/lib/session-access'

export default defineNuxtRouteMiddleware((to) => {
  if (import.meta.server) return

  const nuxtApp = useNuxtApp()
  if (nuxtApp.isHydrating && nuxtApp.payload.serverRendered) return

  const destination = guestDestination(useBrowserSession()?.value, to.query.redirect)
  if (destination) return navigateTo(destination, { replace: true })
})
