import { initializeAuthEmail } from '../utils/auth'

export default defineNitroPlugin(() => {
  initializeAuthEmail()
})
