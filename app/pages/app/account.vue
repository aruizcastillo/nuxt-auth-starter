<script setup lang="ts">
import { sessionStatus } from '~/lib/session-access'

definePageMeta({
  layout: 'application',
  middleware: 'auth',
})

const session = useBrowserSession()
const user = computed(() => session?.value.data?.user)
const canSave = computed(() => sessionStatus(session?.value) === 'authenticated')
const editor = shallowRef(new AbortController())

watch(() => user.value?.id, () => {
  editor.value.abort()
  editor.value = new AbortController()
}, { flush: 'sync' })

onScopeDispose(() => editor.value.abort())
</script>

<template>
  <UiPageContainer size="narrow">
    <h1 class="text-2xl font-semibold">
      {{ $t('account.title') }}
    </h1>
    <dl
      v-if="user"
      class="grid gap-4"
    >
      <div>
        <dt class="text-sm font-medium">
          {{ $t('auth.email') }}
        </dt>
        <dd class="break-all">
          {{ user.email }}
        </dd>
      </div>
      <div>
        <dt class="text-sm font-medium">
          {{ $t('account.verification') }}
        </dt>
        <dd>{{ $t(user.emailVerified ? 'account.verified' : 'account.unverified') }}</dd>
      </div>
    </dl>
    <AccountProfileForm
      v-if="user"
      :key="user.id"
      :name="user.name"
      :can-save="canSave"
      :signal="editor.signal"
    />
  </UiPageContainer>
</template>
