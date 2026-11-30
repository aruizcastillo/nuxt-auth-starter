<script setup lang="ts">
definePageMeta({
  layout: 'application',
  middleware: 'auth',
})

const { data, error, status, refresh } = useCurrentAccount(false)
const user = computed(() => data.value && 'user' in data.value ? data.value.user : undefined)
const editor = shallowRef<{ userId: string, key: symbol, controller: AbortController }>()

watch([() => user.value?.id, status, () => error.value?.status], ([userId, requestStatus, errorStatus]) => {
  // Nuxt clears the data on a failed read. Keep the editor through recoverable errors.
  if (requestStatus === 'idle' || errorStatus === 401) {
    editor.value?.controller.abort()
    editor.value = undefined
  }
  else if (userId && editor.value?.userId !== userId) {
    editor.value?.controller.abort()
    editor.value = { userId, key: Symbol(), controller: new AbortController() }
  }
}, { immediate: true, flush: 'sync' })

onScopeDispose(() => editor.value?.controller.abort())
</script>

<template>
  <UiPageContainer size="narrow">
    <h1 class="text-2xl font-semibold">
      {{ $t('account.title') }}
    </h1>
    <dl
      v-if="user"
      class="grid gap-4"
    >
      <div>
        <dt class="text-sm font-medium">
          {{ $t('auth.email') }}
        </dt>
        <dd class="break-all">
          {{ user.email }}
        </dd>
      </div>
      <div>
        <dt class="text-sm font-medium">
          {{ $t('account.verification') }}
        </dt>
        <dd>{{ $t(user.emailVerified ? 'account.verified' : 'account.unverified') }}</dd>
      </div>
    </dl>
    <AccountProfileForm
      v-if="editor"
      :key="editor.key"
      :name="user?.name"
      :can-save="status === 'success'"
      :signal="editor.controller.signal"
      @saved="refresh()"
    />
    <template v-if="status === 'error' && error?.status !== 401">
      <p role="alert">
        {{ $t('account.loadError') }}
      </p>
      <div>
        <UiButton
          type="button"
          @click="refresh()"
        >
          {{ $t('common.retry') }}
        </UiButton>
      </div>
    </template>
    <p
      v-else-if="!user && status !== 'error'"
      role="status"
    >
      {{ $t('account.loading') }}
    </p>
  </UiPageContainer>
</template>
