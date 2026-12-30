// @vitest-environment happy-dom
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/core/download', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/core/download')>()
  return {
    ...actual,
    downloadSingleResult: vi.fn(),
    downloadAllResults: vi.fn(() => Promise.resolve()),
  }
})

import { downloadAllResults } from '@/core/download'
import { makeImageFile, setupTestStore } from '@/test-utils/testStore'
import StatsBar from './StatsBar.vue'

let wrappers: VueWrapper[] = []
let disposers: Array<() => void> = []

function mountStats(concurrency = 2) {
  const context = setupTestStore({ concurrency })
  const wrapper = mount(StatsBar)
  wrappers.push(wrapper)
  disposers.push(() => context.store.dispose())
  return { ...context, wrapper }
}

beforeEach(() => {
  vi.mocked(downloadAllResults).mockClear()
})

afterEach(() => {
  for (const wrapper of wrappers) wrapper.unmount()
  for (const dispose of disposers) dispose()
  wrappers = []
  disposers = []
})

describe('StatsBar', () => {
  it('shows overall progress as finished / total with a breakdown', async () => {
    const { store, workers, wrapper } = mountStats(2)
    await store.addFiles([
      makeImageFile('a.jpg'),
      makeImageFile('b.jpg'),
      makeImageFile('c.jpg'),
      makeImageFile('d.jpg'),
      makeImageFile('e.jpg'),
    ])

    workers[0]!.respondSuccess(0)
    workers[1]!.respondSuccess(0)
    workers[0]!.respondFailure(1)
    await flushPromises()

    expect(wrapper.find('[data-testid="progress-finished"]').text()).toBe('3')
    expect(wrapper.find('[data-testid="progress-total"]').text()).toBe('5')
    const breakdown = wrapper.find('[data-testid="progress-breakdown"]').text()
    expect(breakdown).toContain('已完成 2')
    expect(breakdown).toContain('失败 1')
    expect(breakdown).toContain('处理中 2')
    expect(wrapper.find('[data-testid="progress"]').text()).toContain('已结束')
  })

  it('disables download-all when there are no completed tasks', async () => {
    const { store, workers, wrapper } = mountStats(1)
    expect(
      (wrapper.find('[data-testid="download-all-button"]').element as HTMLButtonElement).disabled,
    ).toBe(true)

    await store.addFiles([makeImageFile('a.jpg')])
    workers[0]!.respondFailure(0)
    await flushPromises()

    expect(
      (wrapper.find('[data-testid="download-all-button"]').element as HTMLButtonElement).disabled,
    ).toBe(true)
    expect(wrapper.find('[data-testid="progress-finished"]').text()).toBe('1')
    expect(wrapper.find('[data-testid="progress-total"]').text()).toBe('1')
  })

  it('downloads only completed tasks when download-all is clicked', async () => {
    const { store, workers, wrapper } = mountStats(2)
    await store.addFiles([makeImageFile('a.jpg'), makeImageFile('b.jpg'), makeImageFile('c.jpg')])
    workers[0]!.respondSuccess(0, { format: 'webp', size: 42 })
    workers[1]!.respondFailure(0)
    await flushPromises()

    // a is done, b failed, c is still processing.
    expect(store.tasks.map((task) => task.status)).toEqual(['done', 'error', 'processing'])
    const button = wrapper.find('[data-testid="download-all-button"]')
    expect((button.element as HTMLButtonElement).disabled).toBe(false)

    await button.trigger('click')

    expect(downloadAllResults).toHaveBeenCalledTimes(1)
    const passed = vi.mocked(downloadAllResults).mock.calls[0]?.[0]
    expect(passed).toHaveLength(1)
    expect(passed?.[0]).toMatchObject({ originalName: 'a.jpg', format: 'webp' })
  })
})
