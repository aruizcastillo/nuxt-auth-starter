export function useClientSession() {
  return useNuxtApp().$authSession
}
