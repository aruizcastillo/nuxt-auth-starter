<script setup lang="ts">
definePageMeta({
  layout: 'application',
  middleware: 'auth',
})
</script>

<template>
  <UiPageContainer size="narrow">
    <h1 class="text-2xl font-semibold">
      {{ $t('navigation.home') }}
    </h1>
    <div>
      <UiButton as-child>
        <NuxtLink to="/app/account">{{ $t('navigation.account') }}</NuxtLink>
      </UiButton>
    </div>
  </UiPageContainer>
</template>
