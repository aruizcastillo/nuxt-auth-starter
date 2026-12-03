import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { enableAutoUnmount, flushPromises } from '@vue/test-utils'
import { clearNuxtData, createError, useNuxtApp, useNuxtData } from '#imports'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { h, nextTick, shallowRef } from 'vue'
import App from '~/app.vue'
import UserMenu from '~/components/UserMenu.vue'
import ApplicationLayout from '~/layouts/application.vue'
import AccountPage from '~/pages/app/account.vue'

const { signOut, updateUser, signInEmail, refetch } = vi.hoisted(() => ({
  signOut: vi.fn(), updateUser: vi.fn(), signInEmail: vi.fn(), refetch: vi.fn(),
}))

vi.mock('~/lib/auth-client', async (importOriginal) => {
  const { authClient } = await importOriginal<typeof import('~/lib/auth-client')>()
  return {
    authClient: {
      useSession: (fetch?: Parameters<typeof authClient.useSession>[0]) => fetch ? authClient.useSession(fetch) : liveSession,
      signOut,
      updateUser,
      signIn: { email: signInEmail },
    },
  }
})

const user = { id: 'menu-test-user', name: '  álvaro Ruiz', email: 'alvaro@example.test', emailVerified: true }
const otherUser = { id: 'menu-test-other', name: 'Bea', email: 'bea@example.test', emailVerified: true }
let currentUser = user
let signedIn = true
const observe = (account: typeof user | null, error: { status: number } | null = null) => ({
  data: account ? { user: account } : null, error, isPending: false, isRefetching: false, refetch,
})
const liveSession = shallowRef(observe(user))
const loadAccount = vi.fn(() => {
  if (!signedIn) throw createError({ statusCode: 401 })
  return { user: currentUser }
})

registerEndpoint('/api/account', () => loadAccount())
registerEndpoint('/api/auth/get-session', () => signedIn ? { user: currentUser, session: { id: 'menu-test-session', userId: currentUser.id } } : null)

enableAutoUnmount(afterEach)
beforeEach(() => {
  useNuxtApp().runWithContext(() => clearNuxtData(['current-account', 'auth-navigation-session']))
  signOut.mockReset()
  updateUser.mockReset()
  signInEmail.mockReset()
  loadAccount.mockReset()
  currentUser = user
  signedIn = true
  liveSession.value = observe(user)
  refetch.mockReset().mockImplementation(async () => {
    liveSession.value = observe(signedIn ? currentUser : null)
  })
})

function menuItem(label: string) {
  const item = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')]
    .find(node => node.textContent?.trim() === label)
  if (!item) throw new Error(`Missing menu item ${label}`)
  return item
}

it('renders one initial and localized actions without a sidebar provider', async () => {
  const wrapper = await mountSuspended(UserMenu, { props: { user }, attachTo: document.body })
  const trigger = wrapper.get('button[aria-haspopup="menu"]')
  expect(wrapper.get('[data-slot="avatar-fallback"]').text()).toBe('Á')
  expect(wrapper.find('img').exists()).toBe(false)
  expect(trigger.attributes('aria-label')).toContain('User menu for')
  await trigger.trigger('click')
  expect(menuItem('Account').getAttribute('href')).toBe('/app/account')
  menuItem('Sign out').click()
  await nextTick()
  expect(wrapper.emitted('signOut')).toHaveLength(1)

  const i18n = wrapper.vm.$i18n
  try {
    await i18n.setLocale('es')
    await wrapper.setProps({ user: { ...user, name: '   ' } })
    expect(wrapper.get('[data-slot="avatar-fallback"]').text()).toBe('A')
    expect(trigger.attributes('aria-label')).toBe('Menú de usuario de alvaro@example.test')
    await trigger.trigger('click')
    menuItem('Cuenta').click()
    expect(wrapper.emitted('accountSelect')).toHaveLength(1)
  }
  finally {
    await i18n.setLocale('en')
  }
})

it('shares the layout request with the account page and recovers both views on retry', async () => {
  loadAccount.mockImplementationOnce(() => {
    throw createError({ statusCode: 403 })
  })
  const wrapper = await mountSuspended(ApplicationLayout, {
    slots: { default: () => h(AccountPage) },
  })

  expect(loadAccount).toHaveBeenCalledTimes(1)
  expect(wrapper.get('[role="alert"]').text()).toContain('We couldn\'t load your account')
  expect(wrapper.find('[data-slot="sidebar-footer"]').exists()).toBe(false)

  const retry = wrapper.findAll('button').find(button => button.text() === 'Try again')
  if (!retry) throw new Error('Missing account retry button')
  await retry.trigger('click')
  await vi.waitFor(() => {
    expect(wrapper.get('[data-slot="sidebar-footer"]').text()).toContain(user.email)
    expect(wrapper.get('main').text()).toContain(user.email)
  })
  expect(loadAccount).toHaveBeenCalledTimes(2)
})

it('renders the menu for other layout content and signs out only once per attempt', async () => {
  const pending = Promise.withResolvers<{ error: { status: number } }>()
  signOut.mockReturnValueOnce(pending.promise).mockImplementationOnce(async () => {
    signedIn = false
    return { data: { success: true }, error: null }
  })
  const wrapper = await mountSuspended(ApplicationLayout, {
    attachTo: document.body,
    slots: { default: () => h('p', 'Protected content') },
  })

  expect(wrapper.text()).toContain('Protected content')
  const trigger = wrapper.get('button[aria-haspopup="menu"]')
  await trigger.trigger('click')
  menuItem('Sign out').click()
  await vi.waitFor(() => expect(trigger.attributes('aria-expanded')).toBe('false'))
  expect(wrapper.get('[role="status"]').text()).toBe('Signing out…')
  await trigger.trigger('click')
  const busy = menuItem('Signing out…')
  expect(busy.getAttribute('aria-disabled')).toBe('true')
  busy.click()
  expect(signOut).toHaveBeenCalledTimes(1)

  pending.resolve({ error: { status: 500 } })
  await vi.waitFor(() => expect(wrapper.get('[role="alert"]').text()).toContain('We couldn\'t confirm sign-out'))
  expect(wrapper.get('[data-slot="sidebar-footer"]').text()).toContain(user.email)
  expect(refetch).toHaveBeenCalledOnce()
  menuItem('Sign out').click()

  await vi.waitFor(() => {
    expect(wrapper.vm.$router.currentRoute.value.path).toBe('/sign-in')
    expect(wrapper.find('[data-slot="sidebar-footer"]').exists()).toBe(false)
  })
  expect(signOut).toHaveBeenCalledTimes(2)
  expect(refetch).toHaveBeenCalledOnce()
})

it('keeps the view and offers retry when neither the sign-out nor the session lookup confirms it', async () => {
  signOut.mockResolvedValueOnce({ data: { success: false }, error: null })
  const wrapper = await mountSuspended(ApplicationLayout, { attachTo: document.body, route: '/app/account' })
  const lookup = Promise.withResolvers<undefined>()
  refetch.mockImplementationOnce(async () => {
    await lookup.promise
    liveSession.value = observe(user, { status: 503 })
  })

  const trigger = wrapper.get('button[aria-haspopup="menu"]')
  await trigger.trigger('click')
  menuItem('Sign out').click()
  await vi.waitFor(() => expect(refetch).toHaveBeenCalledOnce())
  await trigger.trigger('click')
  expect(menuItem('Signing out…').getAttribute('aria-disabled')).toBe('true')
  menuItem('Signing out…').click()
  expect(signOut).toHaveBeenCalledOnce()

  lookup.resolve(undefined)
  await vi.waitFor(() => expect(wrapper.get('[role="alert"]').text()).toContain('We couldn\'t confirm sign-out'))
  expect(wrapper.get('[data-slot="sidebar-footer"]').text()).toContain(user.email)
  expect(wrapper.vm.$router.currentRoute.value.path).toBe('/app/account')
  expect(menuItem('Sign out').getAttribute('aria-disabled')).toBeNull()
})

it('clears the account before leaving after a lost response and admits a new sign-in', async () => {
  const logout = Promise.withResolvers<never>()
  const save = Promise.withResolvers<{ data: { status: true }, error: null }>()
  signOut.mockReturnValueOnce(logout.promise)
  updateUser.mockReturnValueOnce(save.promise)
  signInEmail.mockImplementationOnce(() => {
    currentUser = otherUser
    signedIn = true
    liveSession.value = observe(otherUser)
    return { data: { redirect: false }, error: null }
  })

  const wrapper = await mountSuspended(App, { attachTo: document.body, route: '/app/account?tab=profile' })
  await vi.waitFor(() => {
    expect(wrapper.vm.$router.currentRoute.value.fullPath).toBe('/app/account?tab=profile')
    expect(wrapper.find('input[name="name"]').exists(), wrapper.text().slice(0, 250)).toBe(true)
  })
  const router = wrapper.vm.$router
  const cleared = vi.fn()
  const removeGuard = router.beforeEach((to) => {
    if (to.fullPath === '/sign-in') {
      wrapper.vm.$nuxt.runWithContext(() => {
        cleared(useNuxtData('current-account').data.value, useNuxtData('auth-navigation-session').data.value)
      })
    }
  })

  try {
    await wrapper.get('input[name="name"]').setValue('Pending private profile')
    await wrapper.get('form').trigger('submit')
    await vi.waitFor(() => expect(updateUser).toHaveBeenCalledOnce())
    const { signal } = updateUser.mock.calls[0]![0].fetchOptions

    await wrapper.get('button[aria-haspopup="menu"]').trigger('click')
    menuItem('Sign out').click()
    await vi.waitFor(() => expect(signOut).toHaveBeenCalledOnce())
    signedIn = false
    liveSession.value = observe(null)
    await nextTick()
    expect(router.currentRoute.value.fullPath).toBe('/app/account?tab=profile')

    logout.reject(new TypeError('Connection lost after request'))
    await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/sign-in'))
    expect(cleared).toHaveBeenCalledExactlyOnceWith(undefined, null)
    expect(signal.aborted).toBe(true)
    save.resolve({ data: { status: true }, error: null })
    await flushPromises()
    await vi.waitFor(() => expect(wrapper.find('input[name="email"]').exists()).toBe(true))
    expect(wrapper.text()).not.toContain(user.email)
    expect(wrapper.text()).not.toContain('Your name was saved.')

    await router.push('/app/account?tab=profile')
    expect(router.currentRoute.value.path).toBe('/sign-in')
    expect(router.currentRoute.value.query.redirect).toBe('/app/account?tab=profile')
    await wrapper.get('input[name="email"]').setValue(otherUser.email)
    await wrapper.get('input[name="password"]').setValue('sample password')
    await wrapper.get('form').trigger('submit')
    await vi.waitFor(() => {
      expect(router.currentRoute.value.fullPath).toBe('/app/account?tab=profile')
      expect(wrapper.get('[data-slot="sidebar-footer"]').text()).toContain(otherUser.email)
    })
    expect(wrapper.text()).not.toContain(user.email)
  }
  finally {
    removeGuard()
  }
})

it('uses the same exit when the native observer detects expiry outside sign-out', async () => {
  const wrapper = await mountSuspended(App, { route: '/app/account?tab=profile' })
  await vi.waitFor(() => expect(wrapper.find('input[name="name"]').exists()).toBe(true))
  signedIn = false
  liveSession.value = observe(null)
  await vi.waitFor(() => {
    expect(wrapper.vm.$router.currentRoute.value.path).toBe('/sign-in')
    expect(wrapper.vm.$router.currentRoute.value.query.redirect).toBe('/app/account?tab=profile')
    expect(wrapper.text()).not.toContain(user.email)
  })
  expect(signOut).not.toHaveBeenCalled()
})
