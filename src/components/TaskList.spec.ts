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

import { downloadSingleResult } from '@/core/download'
import { makeImageFile, setupTestStore } from '@/test-utils/testStore'
import TaskList from './TaskList.vue'

let wrappers: VueWrapper[] = []
let disposers: Array<() => void> = []

function mountList(concurrency = 2) {
  const context = setupTestStore({ concurrency })
  const wrapper = mount(TaskList)
  wrappers.push(wrapper)
  disposers.push(() => context.store.dispose())
  return { ...context, wrapper }
}

beforeEach(() => {
  vi.mocked(downloadSingleResult).mockClear()
})

afterEach(() => {
  for (const wrapper of wrappers) wrapper.unmount()
  for (const dispose of disposers) dispose()
  wrappers = []
  disposers = []
})

describe('TaskList / TaskItem', () => {
  it('shows an empty state without tasks and hides the clear-all action', () => {
    const { wrapper } = mountList()
    expect(wrapper.find('[data-testid="task-list-empty"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="clear-all-button"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="task-item"]')).toHaveLength(0)
  })

  it('renders statuses: processing, queued, completed summary and failed error', async () => {
    const { store, workers, wrapper } = mountList(2)
    await store.addFiles([
      makeImageFile('a.jpg', 'jpeg', 1_000_000),
      makeImageFile('b.jpg'),
      makeImageFile('c.jpg'),
    ])
    await flushPromises()

    let items = wrapper.findAll('[data-testid="task-item"]')
    expect(items.map((item) => item.attributes('data-status'))).toEqual([
      'processing',
      'processing',
      'queued',
    ])
    expect(items.map((item) => item.find('[data-testid="task-status"]').text())).toEqual([
      '处理中',
      '处理中',
      '等待中',
    ])
    expect(items[0]?.find('[data-testid="processing-indicator"]').exists()).toBe(true)
    expect(items[2]?.find('[data-testid="processing-indicator"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="download-button"]')).toHaveLength(0)

    workers[0]!.respondSuccess(0, { size: 300_000, width: 1920, height: 1080, format: 'webp' })
    workers[1]!.respondFailure(0, '无法解码图片，文件可能已损坏或格式不受支持')
    await flushPromises()

    items = wrapper.findAll('[data-testid="task-item"]')
    expect(items.map((item) => item.attributes('data-status'))).toEqual([
      'done',
      'error',
      'processing',
    ])

    const done = items[0]!
    expect(done.find('[data-testid="task-status"]').text()).toBe('已完成')
    expect(done.find('[data-testid="original-size"]').text()).toBe('1.0 MB')
    expect(done.find('[data-testid="output-size"]').text()).toBe('300 KB')
    expect(done.find('[data-testid="savings"]').text()).toBe('节省 70%（700 KB）')
    expect(done.find('[data-testid="output-dimensions"]').text()).toBe('1920x1080')
    expect(done.find('[data-testid="output-format"]').text()).toBe('WebP')
    expect(done.find('[data-testid="download-button"]').exists()).toBe(true)
    expect(done.find('[data-testid="retry-button"]').exists()).toBe(false)

    const failed = items[1]!
    expect(failed.find('[data-testid="task-status"]').text()).toBe('失败')
    expect(failed.find('[data-testid="task-error"]').text()).toContain('无法解码图片')
    expect(failed.find('[data-testid="download-button"]').exists()).toBe(false)
    expect(failed.find('[data-testid="retry-button"]').exists()).toBe(true)
    expect(failed.find('[data-testid="task-summary"]').exists()).toBe(false)

    const processing = items[2]!
    expect(processing.find('[data-testid="download-button"]').exists()).toBe(false)
    expect(processing.find('[data-testid="retry-button"]').exists()).toBe(false)
  })

  it('shows growth instead of a positive saving when the output is larger', async () => {
    const { store, workers, wrapper } = mountList(2)
    await store.addFiles([makeImageFile('small.jpg', 'jpeg', 100_000)])
    workers[0]!.respondSuccess(0, { size: 120_000, format: 'jpeg', width: 10, height: 10 })
    await flushPromises()

    expect(wrapper.find('[data-testid="savings"]').text()).toBe('增大 20%（20 KB）')
    expect(wrapper.find('[data-testid="original-size"]').text()).toBe('100 KB')
    expect(wrapper.find('[data-testid="output-size"]').text()).toBe('120 KB')
  })

  it('selects a completed task when its item is clicked', async () => {
    const { store, workers, wrapper } = mountList(2)
    await store.addFiles([makeImageFile('a.jpg'), makeImageFile('b.jpg')])
    workers[0]!.respondSuccess(0)
    workers[1]!.respondSuccess(0)
    await flushPromises()

    expect(store.selectedTaskId).toBe(store.tasks[0]?.id)
    await wrapper.findAll('[data-testid="task-item"]')[1]!.trigger('click')
    expect(store.selectedTaskId).toBe(store.tasks[1]?.id)
    expect(
      wrapper.findAll('[data-testid="task-item"]')[1]!.attributes('aria-current'),
    ).toBe('true')
  })

  it('downloads a completed task with its original name, blob and output format', async () => {
    const { store, workers, wrapper } = mountList(2)
    await store.addFiles([makeImageFile('photo.png', 'png')])
    workers[0]!.respondSuccess(0, { format: 'jpeg', size: 1234 })
    await flushPromises()

    const result = store.tasks[0]?.result
    expect(result).toBeDefined()
    await wrapper.find('[data-testid="download-button"]').trigger('click')

    expect(downloadSingleResult).toHaveBeenCalledTimes(1)
    expect(downloadSingleResult).toHaveBeenCalledWith({
      originalName: 'photo.png',
      blob: result?.blob,
      format: 'jpeg',
    })
  })

  it('retries a failed task from its item', async () => {
    const { store, workers, wrapper } = mountList(1)
    await store.addFiles([makeImageFile('a.jpg')])
    workers[0]!.respondFailure(0)
    await flushPromises()

    await wrapper.find('[data-testid="retry-button"]').trigger('click')
    await flushPromises()

    expect(store.tasks[0]?.status).toBe('processing')
    expect(workers[0]?.requests[1]).toMatchObject({ generation: 2 })
  })

  it('removes a task from its item', async () => {
    const { store, workers, wrapper } = mountList(1)
    await store.addFiles([makeImageFile('a.jpg'), makeImageFile('b.jpg')])
    workers[0]!.respondSuccess(0)
    await flushPromises()

    await wrapper.findAll('[data-testid="remove-button"]')[0]!.trigger('click')
    expect(store.tasks.map((task) => task.name)).toEqual(['b.jpg'])
    expect(wrapper.findAll('[data-testid="task-item"]')).toHaveLength(1)
  })

  it('clears all tasks from the list header', async () => {
    const { store, wrapper } = mountList(1)
    await store.addFiles([makeImageFile('a.jpg'), makeImageFile('b.jpg')])
    await flushPromises()

    await wrapper.find('[data-testid="clear-all-button"]').trigger('click')
    expect(store.tasks).toEqual([])
    expect(wrapper.find('[data-testid="task-list-empty"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="clear-all-button"]').exists()).toBe(false)
  })
})
