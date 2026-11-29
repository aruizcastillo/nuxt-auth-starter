<script setup lang="ts">
definePageMeta({
  layout: 'application',
  middleware: 'auth',
})

const { data, error, status, refresh } = useCurrentAccount(false)
const user = computed(() => data.value && 'user' in data.value ? data.value.user : undefined)
</script>

<template>
  <UiPageContainer size="narrow">
    <h1 class="text-2xl font-semibold">
      {{ $t('account.title') }}
    </h1>
    <template v-if="user">
      <p>{{ user.name }}</p>
      <p>{{ user.email }}</p>
    </template>
    <template v-else-if="status === 'error' && error?.status !== 401">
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
      v-else
      role="status"
    >
      {{ $t('account.loading') }}
    </p>
  </UiPageContainer>
</template>
