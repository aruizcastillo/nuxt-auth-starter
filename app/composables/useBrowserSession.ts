export function useBrowserSession() {
  return import.meta.client ? useNuxtApp().$authSession : undefined
}
