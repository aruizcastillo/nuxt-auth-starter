import { authClient } from '~/lib/auth-client'

export default defineNuxtPlugin(() => ({
  provide: { authSession: authClient.useSession() },
}))
