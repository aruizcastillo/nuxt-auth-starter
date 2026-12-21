import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { enableAutoUnmount, flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { h, nextTick, shallowRef } from 'vue'
import App from '~/app.vue'
import UserMenu from '~/components/UserMenu.vue'
import ApplicationLayout from '~/layouts/default.vue'

const { signOut, updateUser, signInEmail, refetch, navigateDocument } = vi.hoisted(() => ({
  signOut: vi.fn(), updateUser: vi.fn(), signInEmail: vi.fn(), refetch: vi.fn(),
  navigateDocument: vi.fn(),
}))

vi.mock('~/lib/auth-client', async (importOriginal) => {
  const { authClient } = await importOriginal<typeof import('~/lib/auth-client')>()
  return {
    authClient: {
      useSession: authClient.useSession,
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
mockNuxtImport('useClientSession', () => () => liveSession)
mockNuxtImport('navigateTo', original => (...args: Parameters<typeof import('#app')['navigateTo']>) => {
  if (args[1]?.external) return navigateDocument(...args)
  return original(...args)
})

enableAutoUnmount(afterEach)
beforeEach(() => {
  signOut.mockReset()
  updateUser.mockReset()
  signInEmail.mockReset()
  navigateDocument.mockReset()
  currentUser = user
  signedIn = true
  liveSession.value = observe(user)
  refetch.mockReset().mockImplementation(async () => {
    liveSession.value = observe(signedIn ? currentUser : null)
  })
})

it('keeps desktop navigation inside the private layout and remembers its state', async () => {
  localStorage.removeItem('sidebar_state')
  try {
    const wrapper = await mountSuspended(App, { route: '/' })
    const trigger = wrapper.get('header [data-sidebar="trigger"]')
    expect(wrapper.get('a[href="/"]').attributes('aria-label')).toBe('Home')
    expect(wrapper.find('footer').exists()).toBe(true)
    expect(trigger.attributes('aria-expanded')).toBe('true')
    await trigger.trigger('click')
    expect(localStorage.getItem('sidebar_state')).toBe('false')
    expect(document.cookie).not.toContain('sidebar_state=')
    wrapper.unmount()
    const reloaded = await mountSuspended(App, { route: '/account' })
    expect(reloaded.get('header [data-sidebar="trigger"]').attributes('aria-expanded')).toBe('false')
  }
  finally {
    localStorage.removeItem('sidebar_state')
  }
})

it.each([
  { path: '/', query: {} },
  { path: '/?tab=overview#heading', query: { redirect: '/?tab=overview#heading' } },
  { path: '/account', query: { redirect: '/account' } },
])('redirects a guest from $path with only the required query', async ({ path, query }) => {
  liveSession.value = observe(null)
  const wrapper = await mountSuspended(App, { route: path })
  const router = wrapper.vm.$router

  await vi.waitFor(() => {
    expect(router.currentRoute.value.fullPath).toBe(router.resolve({ path: '/sign-in', query }).fullPath)
  })
})

it.each(['/sign-in', '/register'])('omits private navigation on %s', async (route) => {
  liveSession.value = observe(null)
  const wrapper = await mountSuspended(App, { route })
  expect(wrapper.find('header svg').exists()).toBe(true)
  expect(wrapper.find('footer').exists()).toBe(true)
  expect(wrapper.find('[data-sidebar="trigger"], a[href="/"], a[href="/account"]').exists()).toBe(false)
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
  expect(menuItem('Account').getAttribute('href')).toBe('/account')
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

it.each([
  { locale: 'en', pending: 'Checking your session…', error: 'We couldn’t check your session. Try again.', retry: 'Try again' },
  { locale: 'es', pending: 'Comprobando tu sesión…', error: 'No se pudo comprobar tu sesión. Vuelve a intentarlo.', retry: 'Volver a intentar' },
] as const)('gates private content and offers a localized session retry ($locale)', async ({ locale, pending, error, retry }) => {
  liveSession.value = { ...observe(null), isPending: true }
  const wrapper = await mountSuspended(App, { route: '/account' })
  const i18n = wrapper.vm.$i18n
  const originalLocale = i18n.locale

  try {
    await i18n.setLocale(locale)
    expect(wrapper.get('[role="status"]').text()).toBe(pending)
    expect(wrapper.find('form').exists()).toBe(false)
    liveSession.value = observe(null, { status: 503 })
    await nextTick()
    expect(wrapper.get('[role="alert"]').text()).toBe(error)
    expect(wrapper.find('[data-slot="sidebar-footer"]').exists()).toBe(false)

    const retryButton = wrapper.get('[role="alert"] + div button')
    expect(retryButton.text()).toBe(retry)
    await retryButton.trigger('click')
    await vi.waitFor(() => {
      expect(wrapper.get('[data-slot="sidebar-footer"]').text()).toContain(user.email)
      expect(wrapper.get('main').text()).toContain(user.email)
    })
    expect(refetch).toHaveBeenCalledOnce()
  }
  finally {
    await i18n.setLocale(originalLocale)
  }
})

it.each(['/sign-in', '/register'])('redirects an active session resolved after entry to %s', async (path) => {
  liveSession.value = { ...observe(null), isPending: true }
  const wrapper = await mountSuspended(App, { route: `${path}?redirect=//example.test` })
  const router = wrapper.vm.$router
  expect(router.currentRoute.value.path).toBe(path)

  liveSession.value = observe(null, { status: 503 })
  await vi.waitFor(() => expect(wrapper.get('[role="alert"]').text()).toContain('check your session'))
  await wrapper.get('[role="alert"] + button').trigger('click')
  await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/'))
  expect(refetch).toHaveBeenCalledOnce()
})

it.each([
  {
    path: '/account?tab=profile#display-name',
    middleware: 'auth',
    content: '[role="status"]',
    user: null,
    destination: { path: '/sign-in', query: { redirect: '/account?tab=profile#display-name' } },
  },
  {
    path: '/sign-in?redirect=/account',
    middleware: 'guest',
    content: 'form',
    user,
    destination: { path: '/account', query: {} },
  },
] as const)('redirects when the session resolves on a route with $middleware in its middleware array', async (testCase) => {
  liveSession.value = { ...observe(null), isPending: true }
  const wrapper = await mountSuspended(App, { route: '/forgot-password' })
  const router = wrapper.vm.$router
  const record = router.resolve(testCase.path).matched.at(-1)
  if (!record) throw new Error(`Missing route record for ${testCase.path}`)

  const originalMiddleware = record.meta.middleware
  record.meta.middleware = [() => {}, testCase.middleware]
  try {
    await router.push(testCase.path)
    await vi.waitFor(() => expect(wrapper.find(testCase.content).exists()).toBe(true))
    expect(router.currentRoute.value.fullPath).toBe(testCase.path)

    liveSession.value = observe(testCase.user)
    await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe(router.resolve(testCase.destination).fullPath))
  }
  finally {
    record.meta.middleware = originalMiddleware
  }
})

it('renders the menu for other layout content and signs out only once per attempt', async () => {
  const pending = Promise.withResolvers<{ error: { status: number } }>()
  signOut.mockReturnValueOnce(pending.promise).mockResolvedValueOnce({ data: { success: true }, error: null })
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

  pending.resolve({ error: { status: 403 } })
  await vi.waitFor(() => expect(wrapper.get('[role="alert"]').text()).toContain('We couldn\'t confirm sign-out'))
  expect(wrapper.get('[data-slot="sidebar-footer"]').text()).toContain(user.email)
  expect(refetch).not.toHaveBeenCalled()
  menuItem('Sign out').click()

  await vi.waitFor(() => {
    expect(navigateDocument).toHaveBeenCalledExactlyOnceWith('/sign-in', { external: true, replace: true })
    expect(wrapper.find('[data-slot="sidebar-footer"]').exists()).toBe(false)
  })
  expect(signOut).toHaveBeenCalledTimes(2)
  expect(liveSession.value.data?.user).toBe(user)
  expect(refetch).not.toHaveBeenCalled()
})

it('keeps the view and offers retry when neither the sign-out nor the session lookup confirms it', async () => {
  signOut.mockResolvedValueOnce({ data: { success: false }, error: null })
  const wrapper = await mountSuspended(ApplicationLayout, { attachTo: document.body, route: '/account' })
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
  expect(wrapper.vm.$router.currentRoute.value.path).toBe('/account')
  expect(menuItem('Sign out').getAttribute('aria-disabled')).toBeNull()
  signedIn = false
  await wrapper.get('[role="alert"] + div button').trigger('click')
  await vi.waitFor(() => expect(wrapper.vm.$router.currentRoute.value.path).toBe('/sign-in'))
  expect(refetch).toHaveBeenCalledTimes(2)
  expect(signOut).toHaveBeenCalledOnce()
})

it.each([false, true])('ignores a late sign-out after a change of identity (returns to A: %s)', async (returnsToFirstUser) => {
  const firstAttempt = Promise.withResolvers<{ data: { success: true }, error: null }>()
  const currentAttempt = Promise.withResolvers<{ error: { status: number } }>()
  signOut.mockReturnValueOnce(firstAttempt.promise).mockReturnValueOnce(currentAttempt.promise)
  const wrapper = await mountSuspended(ApplicationLayout, { attachTo: document.body, route: '/account' })
  const trigger = wrapper.get('button[aria-haspopup="menu"]')

  await trigger.trigger('click')
  menuItem('Sign out').click()
  await vi.waitFor(() => expect(signOut).toHaveBeenCalledOnce())
  await vi.waitFor(() => expect(trigger.attributes('aria-expanded')).toBe('false'))

  liveSession.value = observe(otherUser)
  if (returnsToFirstUser) liveSession.value = observe(user)
  await nextTick()
  expect(wrapper.get('[data-slot="sidebar-footer"]').text()).toContain(returnsToFirstUser ? user.email : otherUser.email)
  await trigger.trigger('click')
  menuItem('Sign out').click()
  await vi.waitFor(() => expect(signOut).toHaveBeenCalledTimes(2))

  firstAttempt.resolve({ data: { success: true }, error: null })
  await flushPromises()
  expect(navigateDocument).not.toHaveBeenCalled()
  expect(refetch).not.toHaveBeenCalled()
  expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  expect(wrapper.get('[role="status"]').text()).toBe('Signing out…')

  currentAttempt.resolve({ error: { status: 403 } })
  await vi.waitFor(() => expect(wrapper.get('[role="alert"]').text()).toContain('We couldn\'t confirm sign-out'))
  expect(wrapper.get('[role="status"]').text()).toBe('')
})

it.each([
  { outcome: 'guest', account: null },
  { outcome: 'active session', account: user },
])('waits for the replacement session read after a lost sign-out response ($outcome)', async ({ account }) => {
  signOut.mockRejectedValueOnce(new TypeError('Connection lost after request'))
  refetch.mockImplementationOnce(async () => {
    liveSession.value = { ...observe(user), isRefetching: true }
  })
  const wrapper = await mountSuspended(ApplicationLayout, { attachTo: document.body, route: '/account' })
  const trigger = wrapper.get('button[aria-haspopup="menu"]')
  await trigger.trigger('click')
  menuItem('Sign out').click()
  await vi.waitFor(() => expect(refetch).toHaveBeenCalledOnce())
  await flushPromises()

  expect(wrapper.get('[role="status"]').text()).toBe('Signing out…')
  expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  await trigger.trigger('click')
  expect(menuItem('Signing out…').getAttribute('aria-disabled')).toBe('true')

  signedIn = account !== null
  liveSession.value = observe(account)
  if (account) {
    await vi.waitFor(() => expect(wrapper.get('[role="alert"]').text()).toContain('We couldn\'t confirm sign-out'))
    expect(menuItem('Sign out').getAttribute('aria-disabled')).toBeNull()
    expect(wrapper.vm.$router.currentRoute.value.path).toBe('/account')
  }
  else {
    await vi.waitFor(() => expect(wrapper.vm.$router.currentRoute.value.fullPath).toBe('/sign-in'))
    expect(wrapper.find('[data-slot="sidebar-footer"]').exists()).toBe(false)
  }
  expect(signOut).toHaveBeenCalledOnce()
  expect(refetch).toHaveBeenCalledOnce()
  expect(navigateDocument).not.toHaveBeenCalled()
})

it('clears the account on confirmed session loss during sign-out and ignores its late response', async () => {
  const logout = Promise.withResolvers<never>()
  const save = Promise.withResolvers<{ data: { status: true }, error: null }>()
  signOut.mockReturnValueOnce(logout.promise)
  updateUser.mockReturnValueOnce(save.promise)
  signInEmail.mockResolvedValueOnce({ data: { redirect: false }, error: null })

  const wrapper = await mountSuspended(App, { attachTo: document.body, route: '/account?tab=profile' })
  await vi.waitFor(() => {
    expect(wrapper.vm.$router.currentRoute.value.fullPath).toBe('/account?tab=profile')
    expect(wrapper.find('input[name="name"]').exists(), wrapper.text().slice(0, 250)).toBe(true)
  })
  const router = wrapper.vm.$router
  const enteredPrivate = vi.fn()
  const removeGuard = router.beforeEach((to) => {
    if (to.path === '/account' && signedIn) enteredPrivate(to.fullPath)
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
    expect(signal.aborted).toBe(true)
    await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/sign-in'))

    logout.reject(new TypeError('Connection lost after request'))
    save.resolve({ data: { status: true }, error: null })
    await flushPromises()
    expect(refetch).not.toHaveBeenCalled()
    expect(navigateDocument).not.toHaveBeenCalled()
    await vi.waitFor(() => expect(wrapper.find('input[name="email"]').exists()).toBe(true))
    expect(wrapper.text()).not.toContain(user.email)
    expect(wrapper.text()).not.toContain('Your name was saved.')

    const destination = '/account?tab=profile#display-name'
    await router.push(destination)
    expect(router.currentRoute.value.path).toBe('/sign-in')
    expect(router.currentRoute.value.query.redirect).toBe(destination)
    await wrapper.get('input[name="email"]').setValue(otherUser.email)
    await wrapper.get('input[name="password"]').setValue('sample password')
    await wrapper.get('form').trigger('submit')
    await vi.waitFor(() => expect(signInEmail).toHaveBeenCalledOnce())
    expect(router.currentRoute.value.path).toBe('/sign-in')
    signedIn = true
    currentUser = otherUser
    liveSession.value = observe(otherUser)
    await vi.waitFor(() => {
      expect(router.currentRoute.value.fullPath).toBe(destination)
      expect(wrapper.get('[data-slot="sidebar-footer"]').text()).toContain(otherUser.email)
    })
    expect(wrapper.text()).not.toContain(user.email)
    expect(enteredPrivate).toHaveBeenCalledExactlyOnceWith(destination)
  }
  finally {
    removeGuard()
  }
})

it('treats a guest snapshot published alongside a sign-out rejection as a completed sign-out', async () => {
  const pending = Promise.withResolvers<{ error: { status: number } }>()
  signOut.mockReturnValueOnce(pending.promise)
  const wrapper = await mountSuspended(ApplicationLayout, { attachTo: document.body, route: '/account?tab=profile' })
  await wrapper.get('button[aria-haspopup="menu"]').trigger('click')
  menuItem('Sign out').click()
  await vi.waitFor(() => expect(signOut).toHaveBeenCalledOnce())

  pending.resolve({ error: { status: 403 } })
  queueMicrotask(() => {
    liveSession.value = observe(null)
  })

  await vi.waitFor(() => expect(wrapper.vm.$router.currentRoute.value.fullPath).toBe('/sign-in'))
  expect(refetch).not.toHaveBeenCalled()
})

it('uses the same exit when the native observer detects expiry outside sign-out', async () => {
  const wrapper = await mountSuspended(App, { route: '/account?tab=profile' })
  await vi.waitFor(() => expect(wrapper.find('input[name="name"]').exists()).toBe(true))
  signedIn = false
  liveSession.value = observe(null)
  await vi.waitFor(() => {
    expect(wrapper.vm.$router.currentRoute.value.path).toBe('/sign-in')
    expect(wrapper.vm.$router.currentRoute.value.query.redirect).toBe('/account?tab=profile')
    expect(wrapper.text()).not.toContain(user.email)
  })
  expect(signOut).not.toHaveBeenCalled()
})
