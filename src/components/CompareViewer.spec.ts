// @vitest-environment happy-dom
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { makeImageFile, setupTestStore } from '@/test-utils/testStore'
import CompareViewer from './CompareViewer.vue'
import TaskList from './TaskList.vue'

let wrappers: VueWrapper[] = []
let disposers: Array<() => void> = []

function mountViewer(concurrency = 2) {
  const context = setupTestStore({ concurrency })
  const wrapper = mount(CompareViewer)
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

describe('CompareViewer', () => {
  it('shows a placeholder when there is no completed task', async () => {
    const { store, wrapper } = mountViewer()
    expect(wrapper.find('[data-testid="compare-empty"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="compare-viewer"]').exists()).toBe(false)

    await store.addFiles([makeImageFile('a.jpg')])
    await flushPromises()
    // Processing task is not previewable yet.
    expect(wrapper.find('[data-testid="compare-empty"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="compare-viewer"]').exists()).toBe(false)
  })

  it('automatically previews the first completed task and switches when the selection changes', async () => {
    const { store, workers, wrapper } = mountViewer(2)
    await store.addFiles([makeImageFile('a.jpg'), makeImageFile('b.jpg')])
    workers[0]!.respondSuccess(0, { format: 'webp' })
    workers[1]!.respondSuccess(0, { format: 'jpeg' })
    await flushPromises()

    const [a, b] = store.tasks as [(typeof store.tasks)[number], (typeof store.tasks)[number]]
    expect(store.selectedTaskId).toBe(a.id)
    expect(wrapper.find('[data-testid="compare-title"]').text()).toBe('a.jpg')
    expect(wrapper.find('[data-testid="original-image"]').attributes('src')).toBe(a.originalUrl)
    expect(wrapper.find('[data-testid="result-image"]').attributes('src')).toBe(a.result!.url)

    store.selectTask(b.id)
    await flushPromises()

    expect(wrapper.find('[data-testid="compare-title"]').text()).toBe('b.jpg')
    expect(wrapper.find('[data-testid="original-image"]').attributes('src')).toBe(b.originalUrl)
    expect(wrapper.find('[data-testid="result-image"]').attributes('src')).toBe(b.result!.url)

    wrapper.unmount()
    wrappers = wrappers.filter((item) => item !== wrapper)
    const listWrapper = mount(TaskList)
    wrappers.push(listWrapper)
    await listWrapper.findAll('[data-testid="task-item"]')[0]!.trigger('click')
    expect(store.selectedTaskId).toBe(a.id)
  })

  it('switches between side-by-side and slider modes', async () => {
    const { store, workers, wrapper } = mountViewer(1)
    await store.addFiles([makeImageFile('a.jpg')])
    workers[0]!.respondSuccess(0)
    await flushPromises()

    expect(wrapper.find('[data-testid="side-by-side"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="slider-view"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="mode-side-by-side"]').attributes('aria-pressed')).toBe('true')

    await wrapper.find('[data-testid="mode-slider"]').trigger('click')
    expect(wrapper.find('[data-testid="side-by-side"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="slider-view"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="mode-slider"]').attributes('aria-pressed')).toBe('true')

    await wrapper.find('[data-testid="mode-side-by-side"]').trigger('click')
    expect(wrapper.find('[data-testid="side-by-side"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="slider-view"]').exists()).toBe(false)
  })

  it('updates the clip-path of the result layer as the slider moves', async () => {
    const { store, workers, wrapper } = mountViewer(1)
    await store.addFiles([makeImageFile('a.jpg')])
    workers[0]!.respondSuccess(0)
    await flushPromises()

    await wrapper.find('[data-testid="mode-slider"]').trigger('click')
    const layer = () => wrapper.find('[data-testid="slider-result-layer"]')
    expect(layer().attributes('style')).toContain('clip-path: inset(0 50% 0 0)')

    const slider = wrapper.find('[data-testid="compare-slider"]')
    await slider.setValue('100')
    expect(layer().attributes('style')).toContain('clip-path: inset(0 0% 0 0)')
    expect(wrapper.find('[data-testid="slider-divider"]').attributes('style')).toContain('left: 100%')

    await slider.setValue('0')
    expect(layer().attributes('style')).toContain('clip-path: inset(0 100% 0 0)')

    await slider.setValue('25')
    expect(layer().attributes('style')).toContain('clip-path: inset(0 75% 0 0)')
  })

  it('uses object-contain so images of different sizes keep their aspect ratio', async () => {
    const { store, workers, wrapper } = mountViewer(1)
    await store.addFiles([makeImageFile('a.jpg')])
    workers[0]!.respondSuccess(0, { width: 1920, height: 960 })
    await flushPromises()

    expect(wrapper.find('[data-testid="original-image"]').classes()).toContain('object-contain')
    expect(wrapper.find('[data-testid="result-image"]').classes()).toContain('object-contain')
    expect(wrapper.find('[data-testid="original-label"]').text()).toBe('原图')
    expect(wrapper.find('[data-testid="result-label"]').text()).toBe('压缩后')

    await wrapper.find('[data-testid="mode-slider"]').trigger('click')
    expect(wrapper.find('[data-testid="slider-original-layer"]').classes()).toContain(
      'object-contain',
    )
    expect(wrapper.find('[data-testid="slider-result-layer"]').classes()).toContain('object-contain')
  })
})
