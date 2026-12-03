<script setup lang="ts">
import { guestDestination, sessionStatus } from '~/lib/session-access'

const session = useBrowserSession()
const ready = useAuthLinkReady()
const nuxtApp = useNuxtApp()
const router = useRouter()
const route = useRoute()
const status = computed(() => sessionStatus(session?.value))

watch([ready, status, () => route.fullPath], ([hydrated]) => {
  if (!hydrated || router.currentRoute.value.fullPath !== route.fullPath) return
  if (route.meta.middleware !== 'guest') return

  const destination = guestDestination(session?.value, route.query.redirect)
  if (destination) return nuxtApp.runWithContext(() => navigateTo(destination, { replace: true }))
}, { immediate: true })
</script>

<template>
  <div
    v-if="ready && status === 'error'"
    class="space-y-2"
  >
    <p role="alert">
      {{ $t('auth.errors.sessionLookup') }}
    </p>
    <UiButton
      type="button"
      @click="session?.refetch()"
    >
      {{ $t('common.retry') }}
    </UiButton>
  </div>
</template>
