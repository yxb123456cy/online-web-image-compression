import { afterEach, describe, expect, it, vi } from 'vitest'

import { DEFAULT_SETTINGS } from '@/core/types'
import { makeImageFile, makeTextFile, setupTestStore } from '@/test-utils/testStore'

afterEach(() => {
  vi.useRealTimers()
})

describe('compressor store', () => {
  it('starts with default settings and an empty state', () => {
    const { store } = setupTestStore()
    expect(store.settings).toEqual(DEFAULT_SETTINGS)
    expect(store.settings).toMatchObject({ format: 'original', quality: 80, maxWidth: null, maxHeight: null })
    expect(store.tasks).toEqual([])
    expect(store.selectedTaskId).toBeNull()
    expect(store.totalCount).toBe(0)
    expect(store.finishedCount).toBe(0)
    store.dispose()
  })

  it('validates input, creates tasks for valid files and enqueues them with current settings', async () => {
    const { store, workers, createObjectURL } = setupTestStore({ concurrency: 1 })

    const rejected = await store.addFiles([
      makeImageFile('photo.jpg', 'jpeg'),
      makeTextFile('notes.txt'),
      makeImageFile('graphic.png', 'png'),
    ])

    expect(rejected).toHaveLength(1)
    expect(rejected[0]).toMatchObject({ reason: 'unsupported-format' })
    expect(rejected[0]?.file.name).toBe('notes.txt')

    expect(store.tasks.map((task) => task.name)).toEqual(['photo.jpg', 'graphic.png'])
    expect(store.totalCount).toBe(2)
    // Concurrency is 1, so the first task is processing and the second is queued.
    expect(store.tasks[0]?.status).toBe('processing')
    expect(store.tasks[1]?.status).toBe('queued')
    expect(createObjectURL).toHaveBeenCalledTimes(2)
    expect(workers[0]?.requests).toHaveLength(1)
    expect(workers[0]?.requests[0]).toMatchObject({
      taskId: store.tasks[0]?.id,
      generation: store.tasks[0]?.generation,
      inputFormat: 'jpeg',
      settings: DEFAULT_SETTINGS,
    })
    store.dispose()
  })

  it('stores completed results, auto-selects the first done task and counts progress', async () => {
    const { store, workers, createObjectURL } = setupTestStore({ concurrency: 2 })
    await store.addFiles([makeImageFile('a.jpg'), makeImageFile('b.jpg')])
    expect(store.tasks.map((task) => task.status)).toEqual(['processing', 'processing'])
    expect(store.processingCount).toBe(2)

    workers[0]!.respondSuccess(0, { size: 3, width: 10, height: 20, format: 'webp' })

    const first = store.tasks[0]!
    expect(first.status).toBe('done')
    expect(first.result).toMatchObject({ size: 3, width: 10, height: 20, format: 'webp' })
    expect(first.result?.url).toBe('blob:mock-3')
    expect(createObjectURL).toHaveBeenCalledTimes(3)
    expect(store.doneCount).toBe(1)
    expect(store.finishedCount).toBe(1)
    expect(store.selectedTaskId).toBe(first.id)
    expect(store.selectedTask?.name).toBe('a.jpg')
    expect(store.doneTasks.map((task) => task.name)).toEqual(['a.jpg'])

    workers[1]!.respondFailure(0, '无法解码图片，文件可能已损坏或格式不受支持')
    expect(store.tasks[1]?.status).toBe('error')
    expect(store.tasks[1]?.error).toContain('无法解码图片')
    expect(store.errorCount).toBe(1)
    expect(store.finishedCount).toBe(2)
    expect(store.doneTasks).toHaveLength(1)
    store.dispose()
  })

  it('selects the first done task when the selected task fails', async () => {
    const { store, workers } = setupTestStore({ concurrency: 2 })
    await store.addFiles([makeImageFile('a.jpg'), makeImageFile('b.jpg')])

    workers[0]!.respondFailure(0)
    workers[1]!.respondSuccess(0)

    expect(store.tasks[0]?.status).toBe('error')
    expect(store.tasks[1]?.status).toBe('done')
    expect(store.selectedTaskId).toBe(store.tasks[1]?.id)
    store.dispose()
  })

  it('removes tasks, cancels in-flight work, releases URLs and ignores late results', async () => {
    const { store, workers, revokeObjectURL } = setupTestStore({ concurrency: 1 })
    await store.addFiles([makeImageFile('a.jpg'), makeImageFile('b.jpg')])

    workers[0]!.respondSuccess(0)
    const [a, b] = store.tasks as [(typeof store.tasks)[number], (typeof store.tasks)[number]]
    expect(a.status).toBe('done')
    expect(b.status).toBe('processing')
    expect(store.selectedTaskId).toBe(a.id)

    store.removeTask(a.id)
    expect(revokeObjectURL).toHaveBeenCalledWith(a.originalUrl)
    expect(revokeObjectURL).toHaveBeenCalledWith(a.result!.url)
    expect(store.tasks.map((task) => task.id)).toEqual([b.id])
    expect(store.selectedTaskId).toBeNull()

    // Removing a task that is currently processing drops its late result.
    store.removeTask(b.id)
    expect(revokeObjectURL).toHaveBeenCalledWith(b.originalUrl)
    expect(store.tasks).toEqual([])

    workers[0]!.respondSuccess(1)
    expect(store.tasks).toEqual([])
    expect(store.totalCount).toBe(0)
    store.dispose()
  })

  it('retries failed tasks with a new generation and the current settings', async () => {
    const { store, workers } = setupTestStore({ concurrency: 1 })
    // No tasks yet, so changing settings does not schedule a reprocess.
    store.settings.format = 'webp'
    await store.addFiles([makeImageFile('a.jpg')])

    expect(workers[0]?.requests[0]).toMatchObject({ generation: 1, settings: { format: 'webp' } })
    workers[0]!.respondFailure(0)

    const task = store.tasks[0]!
    expect(task.status).toBe('error')
    expect(store.processingCount).toBe(0)

    store.retryTask(task.id)
    expect(store.tasks[0]?.status).toBe('processing')
    expect(store.tasks[0]?.generation).toBe(2)
    expect(workers[0]?.requests[1]).toMatchObject({
      taskId: task.id,
      generation: 2,
      settings: { format: 'webp' },
    })

    workers[0]!.respondSuccess(1)
    expect(store.tasks[0]?.status).toBe('done')
    expect(store.tasks[0]?.error).toBeNull()
    store.dispose()
  })

  it('ignores retry for tasks that are not failed', async () => {
    const { store, workers } = setupTestStore({ concurrency: 1 })
    await store.addFiles([makeImageFile('a.jpg')])
    store.retryTask(store.tasks[0]!.id)
    expect(workers[0]?.requests).toHaveLength(1)
    expect(store.tasks[0]?.status).toBe('processing')
    store.dispose()
  })

  it('switches the selected task only for tasks that exist', async () => {
    const { store } = setupTestStore({ concurrency: 2 })
    await store.addFiles([makeImageFile('a.jpg'), makeImageFile('b.jpg')])
    const [a, b] = store.tasks
    store.selectTask(b!.id)
    expect(store.selectedTaskId).toBe(b!.id)
    store.selectTask(a!.id)
    expect(store.selectedTaskId).toBe(a!.id)
    store.selectTask('missing')
    expect(store.selectedTaskId).toBe(a!.id)
    store.dispose()
  })

  it('reprocesses all tasks with new settings after the 300ms debounce', async () => {
    vi.useFakeTimers()
    const { store, workers, revokeObjectURL } = setupTestStore({ concurrency: 1 })
    await store.addFiles([makeImageFile('a.jpg'), makeImageFile('b.jpg'), makeImageFile('c.jpg')])

    for (let index = 0; index < 3; index++) workers[0]!.respondSuccess(index)
    expect(store.doneTasks).toHaveLength(3)
    expect(workers[0]!.requests).toHaveLength(3)
    const oldResultUrls = store.tasks.map((task) => task.result!.url)

    store.settings.quality = 50

    vi.advanceTimersByTime(299)
    expect(workers[0]!.requests).toHaveLength(3)
    expect(store.tasks.every((task) => task.status === 'done')).toBe(true)

    vi.advanceTimersByTime(1)
    expect(store.tasks.map((task) => task.generation)).toEqual([4, 5, 6])
    expect(store.tasks.map((task) => task.status)).toEqual(['processing', 'queued', 'queued'])
    expect(workers[0]!.requests).toHaveLength(4)
    expect(workers[0]!.requests[3]).toMatchObject({ generation: 4, settings: { quality: 50 } })

    workers[0]!.respondSuccess(3, { size: 1 })
    workers[0]!.respondSuccess(4, { size: 1 })
    workers[0]!.respondSuccess(5, { size: 1 })

    expect(store.doneTasks).toHaveLength(3)
    expect(store.tasks.map((task) => task.result?.size)).toEqual([1, 1, 1])
    for (const url of oldResultUrls) {
      expect(revokeObjectURL).toHaveBeenCalledWith(url)
    }
    expect(store.tasks[0]?.result?.url).not.toBe(oldResultUrls[0])
    store.dispose()
  })

  it('coalesces rapid settings changes into one reprocess with the latest value', async () => {
    vi.useFakeTimers()
    const { store, workers } = setupTestStore({ concurrency: 1 })
    await store.addFiles([makeImageFile('a.jpg')])
    workers[0]!.respondSuccess(0)

    store.settings.quality = 60
    vi.advanceTimersByTime(100)
    store.settings.quality = 70
    vi.advanceTimersByTime(299)
    expect(workers[0]!.requests).toHaveLength(1)

    vi.advanceTimersByTime(1)
    expect(workers[0]!.requests).toHaveLength(2)
    expect(workers[0]!.requests[1]?.settings.quality).toBe(70)
    store.dispose()
  })

  it('clears all tasks, revokes every URL and ignores in-flight results', async () => {
    const { store, workers, revokeObjectURL } = setupTestStore({ concurrency: 2 })
    await store.addFiles([makeImageFile('a.jpg'), makeImageFile('b.jpg')])
    workers[0]!.respondSuccess(0)
    const [a, b] = store.tasks as [(typeof store.tasks)[number], (typeof store.tasks)[number]]

    store.clearAll()

    expect(store.tasks).toEqual([])
    expect(store.selectedTaskId).toBeNull()
    expect(store.totalCount).toBe(0)
    expect(revokeObjectURL).toHaveBeenCalledWith(a.originalUrl)
    expect(revokeObjectURL).toHaveBeenCalledWith(a.result!.url)
    expect(revokeObjectURL).toHaveBeenCalledWith(b.originalUrl)

    workers[1]!.respondSuccess(0)
    expect(store.tasks).toEqual([])
    expect(store.doneCount).toBe(0)
    store.dispose()
  })

  it('disposes workers and cancels pending reprocessing on dispose', async () => {
    vi.useFakeTimers()
    const { store, workers, revokeObjectURL } = setupTestStore({ concurrency: 1 })
    await store.addFiles([makeImageFile('a.jpg')])
    const originalUrl = store.tasks[0]!.originalUrl
    workers[0]!.respondSuccess(0)

    store.settings.quality = 30
    store.dispose()

    expect(workers[0]?.terminated).toBe(true)
    expect(revokeObjectURL).toHaveBeenCalledWith(originalUrl)
    expect(store.tasks).toEqual([])
    expect(store.selectedTaskId).toBeNull()

    vi.advanceTimersByTime(1000)
    expect(workers[0]?.requests).toHaveLength(1)
  })
})
