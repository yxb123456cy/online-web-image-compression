// @vitest-environment happy-dom
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { setupTestStore } from '@/test-utils/testStore'
import SettingsPanel from './SettingsPanel.vue'

let wrappers: VueWrapper[] = []
let disposers: Array<() => void> = []

function mountPanel() {
  const context = setupTestStore()
  const wrapper = mount(SettingsPanel)
  wrappers.push(wrapper)
  disposers.push(() => context.store.dispose())
  return { ...context, wrapper }
}

afterEach(() => {
  for (const wrapper of wrappers) wrapper.unmount()
  for (const dispose of disposers) dispose()
  wrappers = []
  disposers = []
})

describe('SettingsPanel', () => {
  it('shows the default settings', () => {
    const { wrapper } = mountPanel()
    const original = wrapper.find('[data-testid="format-original"]').element as HTMLInputElement
    expect(original.checked).toBe(true)
    expect((wrapper.find('[data-testid="quality-slider"]').element as HTMLInputElement).value).toBe(
      '80',
    )
    expect(wrapper.find('[data-testid="quality-value"]').text()).toBe('80')
    expect((wrapper.find('[data-testid="max-width"]').element as HTMLInputElement).value).toBe('')
    expect((wrapper.find('[data-testid="max-height"]').element as HTMLInputElement).value).toBe('')
  })

  it('syncs the output format to the store', async () => {
    const { store, wrapper } = mountPanel()
    await wrapper.find('[data-testid="format-webp"]').setValue()

    expect(store.settings.format).toBe('webp')
    expect(
      (wrapper.find('[data-testid="format-webp"]').element as HTMLInputElement).checked,
    ).toBe(true)
    expect(
      (wrapper.find('[data-testid="format-original"]').element as HTMLInputElement).checked,
    ).toBe(false)

    await wrapper.find('[data-testid="format-png"]').setValue()
    expect(store.settings.format).toBe('png')
  })

  it('syncs the quality slider and clamps to 1–100 integers', async () => {
    const { store, wrapper } = mountPanel()
    const slider = wrapper.find('[data-testid="quality-slider"]')

    await slider.setValue('50')
    expect(store.settings.quality).toBe(50)
    expect(wrapper.find('[data-testid="quality-value"]').text()).toBe('50')

    const element = slider.element as HTMLInputElement
    element.value = '150'
    await slider.trigger('input')
    expect(store.settings.quality).toBe(100)

    element.value = '0'
    await slider.trigger('input')
    expect(store.settings.quality).toBe(1)
  })

  it('syncs valid max width and height to the store', async () => {
    const { store, wrapper } = mountPanel()

    await wrapper.find('[data-testid="max-width"]').setValue('1920')
    await wrapper.find('[data-testid="max-height"]').setValue('1080')

    expect(store.settings.maxWidth).toBe(1920)
    expect(store.settings.maxHeight).toBe(1080)
    expect(wrapper.find('[data-testid="max-width-error"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="max-height-error"]').exists()).toBe(false)
  })

  it('treats an empty dimension input as unlimited', async () => {
    const { store, wrapper } = mountPanel()
    const width = wrapper.find('[data-testid="max-width"]')

    await width.setValue('1920')
    expect(store.settings.maxWidth).toBe(1920)

    await width.setValue('')
    expect(store.settings.maxWidth).toBeNull()
    expect(wrapper.find('[data-testid="max-width-error"]').exists()).toBe(false)
  })

  it('rejects invalid dimension values, keeps the previous store value and shows an error', async () => {
    const { store, wrapper } = mountPanel()
    const width = wrapper.find('[data-testid="max-width"]')
    await width.setValue('1920')

    for (const invalid of ['0', '-5', '12.5', 'abc', '1e3']) {
      await width.setValue(invalid)
      expect(store.settings.maxWidth).toBe(1920)
      expect(wrapper.find('[data-testid="max-width-error"]').text()).toContain('正整数')
    }

    // Correcting the input clears the error and updates the store.
    await width.setValue('800')
    expect(store.settings.maxWidth).toBe(800)
    expect(wrapper.find('[data-testid="max-width-error"]').exists()).toBe(false)
  })

  it('validates the max height field independently', async () => {
    const { store, wrapper } = mountPanel()
    const height = wrapper.find('[data-testid="max-height"]')

    await height.setValue('0')
    expect(store.settings.maxHeight).toBeNull()
    expect(wrapper.find('[data-testid="max-height-error"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="max-width-error"]').exists()).toBe(false)
  })
})
