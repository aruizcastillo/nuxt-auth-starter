import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { enableAutoUnmount, flushPromises } from '@vue/test-utils'
import { createError } from '#imports'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { h, shallowRef } from 'vue'
import ApplicationLayout from '~/layouts/application.vue'
import AccountPage from '~/pages/app/account.vue'

const { updateUser, useSession } = vi.hoisted(() => ({ updateUser: vi.fn(), useSession: vi.fn() }))
vi.mock('~/lib/auth-client', () => ({ authClient: { updateUser, useSession } }))

const first = { id: 'profile-first', name: 'Ágata', email: 'agata@example.test', emailVerified: true }
const second = { id: 'profile-second', name: 'Bruno', email: 'bruno@example.test', emailVerified: false }
const liveUser = (user: typeof first) => ({ data: { user }, error: null, isPending: false, isRefetching: false })
const liveSession = shallowRef(liveUser(first))
let currentUser = first
type AccountResponse = { user: typeof first }
const loadAccount = vi.fn<() => AccountResponse | Promise<AccountResponse>>(() => ({ user: currentUser }))
registerEndpoint('/api/account', () => loadAccount())
useSession.mockReturnValue(liveSession)

enableAutoUnmount(afterEach)
beforeEach(() => {
  updateUser.mockReset()
  loadAccount.mockReset()
  currentUser = first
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
  currentUser = { ...first, name }
  await input.setValue(` ${name} `)
  await form.trigger('submit')
  await vi.waitFor(() => expect(updateUser).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ name })))
  await vi.waitFor(() => expect(wrapper.text()).toContain('Your name was saved.'))
  await vi.waitFor(() => expect(wrapper.get('[data-slot="sidebar-footer"]').text()).toContain(name))
})

it('keeps the draft after a rejected save and retries only the account read after a confirmed save', async () => {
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
  expect(loadAccount).toHaveBeenCalledTimes(1)

  currentUser = { ...first, name: 'Ana Ruiz' }
  loadAccount.mockImplementationOnce(() => {
    throw createError({ statusCode: 403 })
  })
  await form.trigger('submit')
  await vi.waitFor(() => expect(wrapper.get('[role="alert"]').text()).toContain('We couldn\'t load your account'))
  expect(wrapper.get('form').element).toBe(form.element)
  expect(wrapper.text()).toContain('Your name was saved.')
  expect(button.element.disabled).toBe(true)

  await wrapper.get('[role="alert"] + div button').trigger('click')
  await vi.waitFor(() => expect(wrapper.get('[data-slot="sidebar-footer"]').text()).toContain('Ana Ruiz'))
  expect(wrapper.get('form').element).toBe(form.element)
  expect(input.element.value).toBe('Ana Ruiz')
  expect(button.element.disabled).toBe(false)
  expect(updateUser).toHaveBeenCalledTimes(2)
  expect(loadAccount).toHaveBeenCalledTimes(3)
})

it('discards a late save when the session changes to another user', async () => {
  const pending = Promise.withResolvers<{ data: { status: true }, error: null }>()
  updateUser.mockReturnValueOnce(pending.promise)
  const wrapper = await mountAccount()
  await wrapper.get('input[name="name"]').setValue('Draft from the first account')
  await wrapper.get('form').trigger('submit')
  await vi.waitFor(() => expect(updateUser).toHaveBeenCalledTimes(1))
  const { signal } = updateUser.mock.calls[0]![0].fetchOptions

  currentUser = second
  liveSession.value = liveUser(second)
  await vi.waitFor(() => expect(wrapper.get<HTMLInputElement>('input[name="name"]').element.value).toBe(second.name))
  expect(signal.aborted).toBe(true)
  pending.resolve({ data: { status: true }, error: null })
  await flushPromises()

  expect(loadAccount).toHaveBeenCalledTimes(2)
  expect(wrapper.get('main').text()).toContain('Not verified')
  expect(wrapper.get('main').text()).toContain(second.email)
  expect(wrapper.get('[data-slot="sidebar-footer"]').text()).toContain(second.name)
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
  const read = Promise.withResolvers<AccountResponse | 'unavailable'>()
  updateUser.mockResolvedValueOnce({ data: { status: true }, error: null })
  const wrapper = await mountAccount()
  const waitingForRead = vi.fn()
  loadAccount.mockImplementationOnce(async () => {
    waitingForRead()
    const response = await read.promise
    if (response === 'unavailable') throw createError({ statusCode: 403 })
    return response
  })
  await wrapper.get('input[name="name"]').setValue('Updated first account')
  await wrapper.get('form').trigger('submit')
  await vi.waitFor(() => expect(waitingForRead).toHaveBeenCalledOnce())
  if (readFailed) {
    read.resolve('unavailable')
    await vi.waitFor(() => expect(wrapper.find('[role="alert"]').exists()).toBe(true))
  }

  currentUser = second
  liveSession.value = liveUser(second)
  await vi.waitFor(() => expect(wrapper.find<HTMLInputElement>('input[name="name"]').element?.value).toBe(second.name))
  if (!readFailed) read.resolve({ user: { ...first, name: 'Updated first account' } })
  await flushPromises()

  expect(wrapper.get('[data-slot="sidebar-footer"]').text()).toContain(second.name)
  expect(wrapper.text()).not.toContain('Updated first account')
  expect(wrapper.text()).not.toContain('Your name was saved.')
})
