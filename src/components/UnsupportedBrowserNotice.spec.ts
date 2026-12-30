// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import UnsupportedBrowserNotice from './UnsupportedBrowserNotice.vue'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('UnsupportedBrowserNotice', () => {
  it('renders nothing when the required browser APIs exist', () => {
    vi.stubGlobal('createImageBitmap', vi.fn())
    vi.stubGlobal('OffscreenCanvas', class {})
    const wrapper = mount(UnsupportedBrowserNotice)
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.text()).toBe('')
  })

  it('names the missing API when OffscreenCanvas is unavailable', () => {
    vi.stubGlobal('createImageBitmap', vi.fn())
    vi.stubGlobal('OffscreenCanvas', undefined)
    const wrapper = mount(UnsupportedBrowserNotice)
    const alert = wrapper.find('[role="alert"]')
    expect(alert.exists()).toBe(true)
    expect(alert.text()).toContain('OffscreenCanvas')
    expect(alert.text()).not.toContain('createImageBitmap')
    expect(alert.text()).toContain('不支持')
  })

  it('lists every missing API when none exist', () => {
    vi.stubGlobal('createImageBitmap', undefined)
    vi.stubGlobal('OffscreenCanvas', undefined)
    const wrapper = mount(UnsupportedBrowserNotice)
    const text = wrapper.text()
    expect(text).toContain('createImageBitmap')
    expect(text).toContain('OffscreenCanvas')
  })
})
