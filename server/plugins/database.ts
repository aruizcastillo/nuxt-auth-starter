import { closeRuntimeDatabase } from '../database/runtime'

export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('close', closeRuntimeDatabase)
})
