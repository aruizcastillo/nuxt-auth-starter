import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { enableAutoUnmount, flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { h, shallowRef } from 'vue'
import ApplicationLayout from '~/layouts/application.vue'
import AccountPage from '~/pages/app/account.vue'

const { updateUser, refetch } = vi.hoisted(() => ({ updateUser: vi.fn(), refetch: vi.fn() }))
vi.mock('~/lib/auth-client', async (importOriginal) => {
  const { authClient } = await importOriginal<typeof import('~/lib/auth-client')>()
  return { authClient: { updateUser, useSession: authClient.useSession } }
})

const first = { id: 'profile-first', name: 'Ágata', email: 'agata@example.test', emailVerified: true }
const second = { id: 'profile-second', name: 'Bruno', email: 'bruno@example.test', emailVerified: false }
const liveUser = (user: typeof first, error: { status: number } | null = null) => ({
  data: { user }, error, isPending: false, isRefetching: false, refetch,
})
const liveSession = shallowRef(liveUser(first))
mockNuxtImport('useClientSession', () => () => liveSession)

enableAutoUnmount(afterEach)
beforeEach(() => {
  updateUser.mockReset()
  refetch.mockReset()
  liveSession.value = liveUser(first)
})

const mountAccount = () => mountSuspended(ApplicationLayout, {
  attachTo: document.body,
  slots: { default: () => h(AccountPage) },
})

it('prefills the profile and associates localized errors for the Unicode name limit', async () => {
  updateUser.mockResolvedValue({ data: { status: true }, error: null })
  const wrapper = await mountAccount()
  const input = wrapper.get<HTMLInputElement>('input[name="name"]')
  const form = wrapper.get('form')
  expect(input.element.value).toBe(first.name)
  expect(input.attributes('maxlength')).toBeUndefined()
  expect(wrapper.get('main').text()).toContain(first.email)
  expect(wrapper.get('main').text()).toContain('Verified')

  await input.setValue('🪴'.repeat(101))
  await form.trigger('submit')
  await vi.waitFor(() => {
    expect(input.attributes('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(input.element)
  })
  const error = wrapper.get(`#${input.attributes('aria-describedby')}`)
  expect(error.text()).toBe('Use at most 100 characters.')
  const i18n = wrapper.vm.$i18n
  try {
    await i18n.setLocale('es')
    expect(error.text()).toBe('Usa como máximo 100 caracteres.')
    expect(wrapper.get('main').text()).toContain('Verificado')
    expect(input.element.value).toBe('🪴'.repeat(101))
    expect(updateUser).not.toHaveBeenCalled()
  }
  finally {
    await i18n.setLocale('en')
  }

  const name = '🪴'.repeat(100)
  await input.setValue(` ${name} `)
  await form.trigger('submit')
  await vi.waitFor(() => expect(updateUser).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ name })))
  await vi.waitFor(() => expect(wrapper.text()).toContain('Your name was saved.'))
  liveSession.value = liveUser({ ...first, name })
  await vi.waitFor(() => expect(wrapper.get('[data-slot="sidebar-footer"]').text()).toContain(name))
  expect(refetch).not.toHaveBeenCalled()
})

it('keeps the draft after a rejected save and retries only the session read after a confirmed save', async () => {
  const pending = Promise.withResolvers<{ data: null, error: { status: number } }>()
  updateUser.mockReturnValueOnce(pending.promise).mockResolvedValueOnce({ data: { status: true }, error: null })
  const wrapper = await mountAccount()
  const form = wrapper.get('form')
  const input = wrapper.get<HTMLInputElement>('input[name="name"]')
  const button = wrapper.get<HTMLButtonElement>('button[type="submit"]')

  await input.setValue('  Ana Ruiz  ')
  await form.trigger('submit')
  await form.trigger('submit')
  await vi.waitFor(() => expect(updateUser).toHaveBeenCalledTimes(1))
  expect(button.element.disabled).toBe(true)
  expect(wrapper.text()).toContain('Saving your name')
  pending.resolve({ data: null, error: { status: 500 } })
  await vi.waitFor(() => expect(button.element.disabled).toBe(false))
  expect(wrapper.get('[role="alert"]').text()).toContain('We couldn\'t save your name')
  expect(input.element.value).toBe('  Ana Ruiz  ')
  expect(refetch).not.toHaveBeenCalled()

  await form.trigger('submit')
  await vi.waitFor(() => expect(wrapper.text()).toContain('Your name was saved.'))
  liveSession.value = liveUser(first, { status: 503 })
  await vi.waitFor(() => expect(wrapper.get('[role="alert"]').text()).toBe('We couldn’t check your session. Try again.'))
  expect(wrapper.get('form').element).toBe(form.element)
  expect(wrapper.text()).toContain('Your name was saved.')
  expect(button.element.disabled).toBe(true)
  expect(refetch).not.toHaveBeenCalled()

  refetch.mockImplementationOnce(async () => {
    liveSession.value = liveUser({ ...first, name: 'Ana Ruiz' })
  })
  await wrapper.get('[role="alert"] + div button').trigger('click')
  await vi.waitFor(() => expect(wrapper.get('[data-slot="sidebar-footer"]').text()).toContain('Ana Ruiz'))
  expect(wrapper.get('form').element).toBe(form.element)
  expect(input.element.value).toBe('Ana Ruiz')
  expect(button.element.disabled).toBe(false)
  expect(updateUser).toHaveBeenCalledTimes(2)
  expect(refetch).toHaveBeenCalledOnce()
})

it.each([false, true])('discards a late save when identity changes (returns to A: %s)', async (returnsToFirstUser) => {
  const pending = Promise.withResolvers<{ data: { status: true }, error: null }>()
  updateUser.mockReturnValueOnce(pending.promise)
  const wrapper = await mountAccount()
  await wrapper.get('input[name="name"]').setValue('Draft from the first account')
  await wrapper.get('form').trigger('submit')
  await vi.waitFor(() => expect(updateUser).toHaveBeenCalledTimes(1))
  const { signal } = updateUser.mock.calls[0]![0].fetchOptions

  const oldForm = wrapper.get('form').element
  liveSession.value = liveUser(second)
  if (returnsToFirstUser) liveSession.value = liveUser(first)
  const currentUser = returnsToFirstUser ? first : second
  expect(signal.aborted).toBe(true)
  await vi.waitFor(() => expect(wrapper.get<HTMLInputElement>('input[name="name"]').element.value).toBe(currentUser.name))
  pending.resolve({ data: { status: true }, error: null })
  await flushPromises()

  expect(refetch).not.toHaveBeenCalled()
  expect(wrapper.get('form').element).not.toBe(oldForm)
  expect(wrapper.get('main').text()).toContain(currentUser.email)
  expect(wrapper.get('main').text()).toContain(currentUser.emailVerified ? 'Verified' : 'Not verified')
  expect(wrapper.get('[data-slot="sidebar-footer"]').text()).toContain(currentUser.name)
  expect(wrapper.text()).not.toContain('Your name was saved.')
})

it('honors the server retry interval without clearing the draft', async () => {
  updateUser.mockImplementationOnce(async ({ fetchOptions }) => {
    fetchOptions.onError({ response: new Response(null, { status: 429, headers: { 'X-Retry-After': '1' } }) })
    return { data: null, error: { status: 429 } }
  })
  const wrapper = await mountAccount()
  const form = wrapper.get('form')
  const input = wrapper.get<HTMLInputElement>('input[name="name"]')
  const button = wrapper.get<HTMLButtonElement>('button[type="submit"]')

  await input.setValue('Draft during cooldown')
  await form.trigger('submit')
  await vi.waitFor(() => expect(wrapper.get('[role="alert"]').text()).toContain('Too many attempts'))
  expect(button.element.disabled).toBe(true)
  expect(input.element.value).toBe('Draft during cooldown')
  await form.trigger('submit')
  expect(updateUser).toHaveBeenCalledTimes(1)
  await vi.waitFor(() => expect(button.element.disabled).toBe(false), { timeout: 2000 })
})

it.each([false, true])('switches identity after a profile refresh starts (read has failed: %s)', async (readFailed) => {
  updateUser.mockResolvedValueOnce({ data: { status: true }, error: null })
  const wrapper = await mountAccount()
  const button = wrapper.get<HTMLButtonElement>('button[type="submit"]')
  await wrapper.get('input[name="name"]').setValue('Updated first account')
  await wrapper.get('form').trigger('submit')
  await vi.waitFor(() => expect(wrapper.text()).toContain('Your name was saved.'))
  liveSession.value = readFailed ? liveUser(first, { status: 503 }) : { ...liveUser(first), isRefetching: true }
  await vi.waitFor(() => expect(button.element.disabled).toBe(true))
  liveSession.value = liveUser(second)
  await vi.waitFor(() => expect(wrapper.find<HTMLInputElement>('input[name="name"]').element?.value).toBe(second.name))

  expect(wrapper.get('[data-slot="sidebar-footer"]').text()).toContain(second.name)
  expect(wrapper.text()).not.toContain('Updated first account')
  expect(wrapper.text()).not.toContain('Your name was saved.')
})
