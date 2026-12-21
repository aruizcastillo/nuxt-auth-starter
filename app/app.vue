<script setup lang="ts">
import 'vue-sonner/style.css'

const { locale, t } = useI18n()

useHead(() => ({
  title: t('app.title'),
  htmlAttrs: {
    'lang': locale.value,
    'data-theme': 'light',
    'style': { 'color-scheme': 'light' },
  },
}))
</script>

<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>

  <UiToaster position="top-center" />
</template>
