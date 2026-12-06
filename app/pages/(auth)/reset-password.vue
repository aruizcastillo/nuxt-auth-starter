<script setup lang="ts">
import { safeRedirect } from '#shared/utils/safe-redirect'
import { sessionStatus } from '~/lib/session-access'

const route = useRoute()
const router = useRouter()
const nuxtApp = useNuxtApp()
const linkReady = useAuthLinkReady()
const destination = computed(() => safeRedirect(route.query.redirect))
const heading = useTemplateRef<HTMLHeadingElement>('heading')
const completed = ref(false)
const checkingSession = ref(false)
const session = useClientSession()
const signedIn = computed(() => !checkingSession.value && sessionStatus(session?.value) === 'authenticated')

if (import.meta.server && route.query.token !== undefined) {
  // Nuxt 4.6 serializes the request URL here. The client router can read the browser URL.
  delete nuxtApp.payload.path
}

useHead({ meta: [{ name: 'referrer', content: 'no-referrer' }] })

const token = computed(() => {
  if (!linkReady.value) return undefined

  const value = route.query.token
  if (route.query.error !== undefined || typeof value !== 'string' || !value || /[\s\p{Cc}]/u.test(value)) {
    return undefined
  }
  return value
})

function removeToken() {
  return router.replace({ path: '/reset-password', query: { redirect: destination.value } })
}

async function onInvalidLink() {
  await removeToken()
  await nextTick()
  heading.value?.focus()
}

async function onSuccess() {
  checkingSession.value = true
  completed.value = true
  await removeToken()
  await nextTick()
  heading.value?.focus()

  try {
    await session?.value.refetch()
  }
  finally {
    checkingSession.value = false
  }
}
</script>

<template>
  <UiPageContainer
    size="narrow"
    centered="x"
  >
    <UiCard class="w-full max-w-md">
      <UiCardHeader>
        <h1
          ref="heading"
          tabindex="-1"
          class="text-2xl font-semibold"
        >
          {{ $t(completed ? 'auth.passwordResetComplete' : 'auth.resetPassword') }}
        </h1>
        <UiCardDescription v-if="completed">
          {{ $t(signedIn ? 'auth.passwordResetSwitchAccount' : 'auth.passwordResetCompleteDescription') }}
        </UiCardDescription>
        <UiCardDescription v-else-if="token">
          {{ $t('auth.resetPasswordDescription') }}
        </UiCardDescription>
        <UiCardDescription
          v-else-if="linkReady"
          role="alert"
        >
          {{ $t('auth.errors.resetLink') }}
        </UiCardDescription>
      </UiCardHeader>

      <UiCardContent v-if="!completed && token">
        <AuthResetPasswordForm
          :key="token"
          :token="token"
          @success="onSuccess"
          @invalid-link="onInvalidLink"
        />
      </UiCardContent>

      <UiCardFooter v-if="!checkingSession">
        <UiButton
          variant="link"
          size="sm"
          class="h-auto min-h-8 max-w-full px-0 text-left whitespace-normal"
          as-child
        >
          <NuxtLink
            v-if="completed"
            :to="signedIn ? '/app/account' : { path: '/sign-in', query: { redirect: destination } }"
          >
            {{ $t(signedIn ? 'auth.goToAccount' : 'auth.signIn') }}
          </NuxtLink>
          <NuxtLink
            v-else-if="linkReady"
            :to="{ path: '/forgot-password', query: { redirect: destination } }"
          >
            {{ $t('auth.requestResetLink') }}
          </NuxtLink>
        </UiButton>
      </UiCardFooter>
    </UiCard>
  </UiPageContainer>
</template>
