import { safeRedirect } from '#shared/utils/safe-redirect'

export default defineNuxtRouteMiddleware(async (to) => {
  if (import.meta.server) return

  const nuxtApp = useNuxtApp()
  if (nuxtApp.isHydrating && nuxtApp.payload.serverRendered) return

  if (await useNavigationSession()) {
    return nuxtApp.runWithContext(() => navigateTo(safeRedirect(to.query.redirect)))
  }
})
