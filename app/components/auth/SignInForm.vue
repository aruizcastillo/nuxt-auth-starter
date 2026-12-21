<script setup lang="ts">
import { Field as VeeField, useForm } from 'vee-validate'
import { z } from 'zod'
import { maxPasswordLength, signInPasswordSchema } from '#shared/validation/auth'
import { authClient } from '~/lib/auth-client'
import { shouldShowFieldError } from '~/lib/form-validation'
import { sessionStatus } from '~/lib/session-access'

const emit = defineEmits<{ verificationRequired: [email: string] }>()
const { t } = useI18n()
const id = useId()
const form = useTemplateRef<HTMLFormElement>('form')
const formError = ref<string>()
const session = useClientSession()
const awaitingSession = ref(false)
const { isCoolingDown, respectRetryAfter } = useAuthRetryAfter()

const { handleSubmit, isSubmitting, submitCount, resetForm } = useForm({
  initialValues: { email: '', password: '' },
  validationSchema: z.object({
    email: z.email({ error: 'auth.errors.invalidEmail' }),
    password: signInPasswordSchema,
  }),
})

const isBusy = computed(() => isSubmitting.value || awaitingSession.value)
const statusMessage = computed(() => {
  if (awaitingSession.value) return t('auth.confirmingSignIn')
  return isSubmitting.value ? t('auth.signingIn') : ''
})

watch(() => sessionStatus(session.value), (status) => {
  if (!awaitingSession.value || status === 'pending' || status === 'authenticated') return

  awaitingSession.value = false
  if (status === 'guest') formError.value = 'auth.errors.signInFailed'
})

const submitCredentials = handleSubmit(async (credentials) => {
  try {
    const { data, error } = await authClient.signIn.email({
      ...credentials,
      fetchOptions: {
        retry: 0,
        onError: ({ response }) => respectRetryAfter(response),
      },
    })
    if (error || !data) {
      switch (error?.code) {
        case 'INVALID_EMAIL_OR_PASSWORD':
          formError.value = 'auth.errors.invalidCredentials'
          break
        case 'EMAIL_NOT_VERIFIED':
          resetForm()
          emit('verificationRequired', credentials.email)
          return
        default:
          formError.value = error?.status === 429 ? 'auth.errors.rateLimited' : 'auth.errors.signInFailed'
      }
      return
    }
  }
  catch {
    formError.value = 'auth.errors.signInFailed'
    return
  }

  awaitingSession.value = true
  resetForm()
}, async () => {
  await nextTick()
  form.value?.querySelector<HTMLInputElement>('input[aria-invalid="true"]')?.focus()
})

function onSubmit(event: SubmitEvent) {
  if (isBusy.value || isCoolingDown.value) return
  formError.value = undefined
  return submitCredentials(event)
}
</script>

<template>
  <form
    ref="form"
    method="post"
    novalidate
    @submit.prevent="onSubmit"
  >
    <UiFieldGroup>
      <VeeField
        v-slot="{ componentField, errorMessage }"
        name="email"
      >
        <UiField :data-invalid="shouldShowFieldError(submitCount, errorMessage)">
          <UiFieldLabel :for="`${id}-email`">
            {{ t('auth.email') }}
          </UiFieldLabel>
          <UiInput
            v-bind="componentField"
            :id="`${id}-email`"
            type="email"
            autocomplete="username"
            required
            :aria-invalid="shouldShowFieldError(submitCount, errorMessage)"
            :aria-describedby="shouldShowFieldError(submitCount, errorMessage) ? `${id}-email-error` : undefined"
          />
          <UiFieldError
            v-if="shouldShowFieldError(submitCount, errorMessage)"
            :id="`${id}-email-error`"
          >
            {{ t(errorMessage) }}
          </UiFieldError>
        </UiField>
      </VeeField>

      <VeeField
        v-slot="{ componentField, errorMessage }"
        name="password"
      >
        <UiField :data-invalid="shouldShowFieldError(submitCount, errorMessage)">
          <UiFieldLabel :for="`${id}-password`">
            {{ t('auth.password') }}
          </UiFieldLabel>
          <UiInput
            v-bind="componentField"
            :id="`${id}-password`"
            type="password"
            autocomplete="current-password"
            required
            :aria-invalid="shouldShowFieldError(submitCount, errorMessage)"
            :aria-describedby="shouldShowFieldError(submitCount, errorMessage) ? `${id}-password-error` : undefined"
          />
          <UiFieldError
            v-if="shouldShowFieldError(submitCount, errorMessage)"
            :id="`${id}-password-error`"
          >
            {{ t(errorMessage, { max: maxPasswordLength }) }}
          </UiFieldError>
        </UiField>
      </VeeField>

      <p
        v-if="formError"
        class="text-destructive text-sm"
        role="alert"
      >
        {{ t(formError) }}
      </p>

      <UiButton
        type="submit"
        :disabled="isBusy || isCoolingDown"
      >
        <UiSpinner
          v-if="isBusy"
          data-icon="inline-start"
          aria-hidden="true"
        />
        {{ t(awaitingSession ? 'auth.confirmingSignIn' : 'auth.signIn') }}
      </UiButton>
      <p
        class="sr-only"
        role="status"
      >
        {{ statusMessage }}
      </p>
    </UiFieldGroup>
  </form>
</template>
