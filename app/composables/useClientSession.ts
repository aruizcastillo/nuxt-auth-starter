export function useClientSession() {
  return import.meta.client ? useNuxtApp().$authSession : undefined
}
