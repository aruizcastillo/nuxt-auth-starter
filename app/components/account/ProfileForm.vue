<script setup lang="ts">
import { Field as VeeField, useForm } from 'vee-validate'
import { maxDisplayNameLength, profileSchema } from '#shared/validation/profile'
import { authClient } from '~/lib/auth-client'
import { shouldShowFieldError } from '~/lib/form-validation'

const props = defineProps<{
  name?: string
  canSave: boolean
  signal: AbortSignal
}>()
const { t } = useI18n()
const id = useId()
const form = useTemplateRef<HTMLFormElement>('form')
const formError = ref<string>()
const saved = ref(false)
const { isCoolingDown, respectRetryAfter } = useAuthRetryAfter()

const { handleSubmit, isSubmitting, submitCount, resetForm } = useForm({
  initialValues: { name: props.name ?? '' },
  validationSchema: profileSchema,
})

watch(() => props.name, (name) => {
  if (name !== undefined) resetForm({ values: { name } })
})

const submit = handleSubmit(async ({ name }) => {
  const { signal } = props
  if (signal.aborted || !props.canSave) return

  try {
    const { data, error } = await authClient.updateUser({
      name,
      fetchOptions: {
        signal,
        retry: 0,
        onError: ({ response }) => {
          if (!signal.aborted) respectRetryAfter(response)
        },
      },
    })
    if (signal.aborted) return

    if (error || data?.status !== true) {
      formError.value = error?.status === 429 ? 'auth.errors.rateLimited' : 'account.saveError'
      return
    }
  }
  catch {
    if (!signal.aborted) formError.value = 'account.saveError'
    return
  }

  resetForm({ values: { name } })
  saved.value = true
}, async () => {
  await nextTick()
  form.value?.querySelector<HTMLInputElement>('input[aria-invalid="true"]')?.focus()
})

function onSubmit(event: SubmitEvent) {
  if (props.signal.aborted || !props.canSave || isSubmitting.value || isCoolingDown.value) return
  saved.value = false
  formError.value = undefined
  return submit(event)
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
        name="name"
      >
        <UiField :data-invalid="shouldShowFieldError(submitCount, errorMessage)">
          <UiFieldLabel :for="`${id}-name`">
            {{ t('account.displayName') }}
          </UiFieldLabel>
          <UiInput
            v-bind="componentField"
            :id="`${id}-name`"
            autocomplete="name"
            required
            :readonly="!canSave || isSubmitting"
            :aria-invalid="shouldShowFieldError(submitCount, errorMessage)"
            :aria-describedby="shouldShowFieldError(submitCount, errorMessage) ? `${id}-name-error` : undefined"
          />
          <UiFieldError
            v-if="shouldShowFieldError(submitCount, errorMessage)"
            :id="`${id}-name-error`"
          >
            {{ t(errorMessage, { max: maxDisplayNameLength }) }}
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
        :disabled="!canSave || isSubmitting || isCoolingDown"
      >
        <UiSpinner
          v-if="isSubmitting"
          data-icon="inline-start"
          aria-hidden="true"
        />
        {{ t('account.save') }}
      </UiButton>
      <p
        :class="{ 'sr-only': !saved }"
        role="status"
      >
        {{ saved ? t('account.saved') : isSubmitting ? t('account.saving') : '' }}
      </p>
    </UiFieldGroup>
  </form>
</template>
