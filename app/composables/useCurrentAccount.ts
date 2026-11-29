export function useCurrentAccount(immediate = true) {
  return useFetch('/api/account', { key: 'current-account', cache: 'no-store', immediate })
}
