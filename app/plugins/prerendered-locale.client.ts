export default defineNuxtPlugin({
  enforce: 'pre',
  setup(nuxtApp) {
    if (!nuxtApp.payload.serverRendered || !nuxtApp.payload.prerenderedAt) return

    nuxtApp.hooks.hookOnce('i18n:beforeLocaleSwitch', (options) => {
      if (!options.initialSetup || options.newLocale === options.oldLocale) return

      // Nuxt i18n 10.6 detects the browser locale before hydrating hybrid no_prefix pages.
      const detectedLocale = options.newLocale
      options.newLocale = options.oldLocale
      nuxtApp.hooks.hookOnce('app:suspense:resolve', () => nuxtApp.runWithContext(() => nuxtApp.$i18n.setLocale(detectedLocale)))
    })
  },
})
