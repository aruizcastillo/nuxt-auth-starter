import { guestDestination } from '~/lib/session-access'

export default defineNuxtRouteMiddleware((to) => {
  const destination = guestDestination(useClientSession().value, to.query.redirect)
  if (destination) return navigateTo(destination, { replace: true })
})
