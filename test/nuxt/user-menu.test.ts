import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { enableAutoUnmount } from '@vue/test-utils'
import { createError } from '#imports'
import { afterEach, expect, it, vi } from 'vitest'
import { h, nextTick } from 'vue'
import UserMenu from '~/components/UserMenu.vue'
import ApplicationLayout from '~/layouts/application.vue'
import AccountPage from '~/pages/account.vue'

const { signOut } = vi.hoisted(() => ({ signOut: vi.fn() }))

vi.mock('~/lib/auth-client', async importOriginal => ({
  authClient: {
    useSession: (await importOriginal<typeof import('~/lib/auth-client')>()).authClient.useSession,
    signOut,
  },
}))

const user = { id: 'menu-test-user', name: '  álvaro Ruiz', email: 'alvaro@example.test', emailVerified: true }
const loadAccount = vi.fn(() => ({ user }))
let signedIn = true

registerEndpoint('/api/account', () => loadAccount())
registerEndpoint('/api/auth/get-session', () => signedIn ? { user, session: { id: 'menu-test-session', userId: user.id } } : null)

enableAutoUnmount(afterEach)
afterEach(async () => {
  await nextTick()
  signOut.mockReset()
  loadAccount.mockClear()
  signedIn = true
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
    return { error: null }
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
  await trigger.trigger('click')
  const busy = menuItem('Signing out…')
  expect(busy.getAttribute('aria-disabled')).toBe('true')
  busy.click()
  expect(signOut).toHaveBeenCalledTimes(1)

  pending.resolve({ error: { status: 500 } })
  await vi.waitFor(() => expect(wrapper.get('[role="alert"]').text()).toContain('We couldn\'t sign you out'))
  expect(wrapper.get('[data-slot="sidebar-footer"]').text()).toContain(user.email)
  menuItem('Sign out').click()

  await vi.waitFor(() => {
    expect(wrapper.vm.$router.currentRoute.value.path).toBe('/sign-in')
    expect(wrapper.find('[data-slot="sidebar-footer"]').exists()).toBe(false)
  })
  expect(signOut).toHaveBeenCalledTimes(2)
})
