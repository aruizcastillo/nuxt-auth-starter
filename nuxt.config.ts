import tailwindcss from '@tailwindcss/vite'

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({

  modules: ['@nuxt/eslint', 'shadcn-nuxt', '@nuxtjs/i18n'],

  devtools: {
    enabled: true,
  },

  app: {
    head: {
      link: [
        { rel: 'icon', href: '/favicon.ico' },
      ],
    },
  },

  css: [
    '~/assets/styles/main.css',
  ],

  runtimeConfig: {
    databaseUrl: '',
    betterAuthSecret: '',
    betterAuthUrl: '',
    resendApiKey: '',
    emailFrom: '',
  },
  routeRules: {
    '/**': { prerender: true },

    '/api/**': { prerender: false },

    '/app': { ssr: false, prerender: false },
    '/app/**': { ssr: false, prerender: false },

    '/reset-password': {
      headers: {
        'cache-control': 'private, no-store',
        'referrer-policy': 'no-referrer',
      },
    },
  },

  compatibilityDate: '2025-07-15',

  nitro: {
    prerender: {
      crawlLinks: true,
      routes: ['/verify-email', '/reset-password'],
    },

    vercel: {
    // Nitro 2.13.4's automatic version mapping stops at Node 22.
      functions: { runtime: 'nodejs24.x' },
    },
  },

  vite: {
    plugins: [
      tailwindcss(),
    ],
  },

  typescript: {
    nodeTsConfig: {
      include: [
        '../drizzle.config.ts',
        '../vitest.config.ts',
        '../test/unit/**/*.ts',
        '../test/helpers/**/*.ts',
        '../test/e2e/**/*.ts',
        '../test/fixtures/**/*.ts',
      ],
    },
  },

  eslint: {
    config: {
      stylistic: true,
    },
  },

  i18n: {
    strategy: 'no_prefix',
    defaultLocale: 'en',
    locales: [
      { code: 'en', language: 'en', name: 'English', file: 'en.json' },
      { code: 'es', language: 'es', name: 'Español', file: 'es.json' },
    ],
    detectBrowserLanguage: {
      useCookie: true,
      cookieKey: 'i18n_redirected',
    },
  },
})
