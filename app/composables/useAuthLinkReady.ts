export function useAuthLinkReady() {
  const ready = ref(import.meta.client && !useNuxtApp().isHydrating)

  if (import.meta.client && !ready.value) {
    onNuxtReady(() => {
      ready.value = true
    })
  }

  return ready
}
