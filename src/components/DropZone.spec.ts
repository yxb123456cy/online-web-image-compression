// @vitest-environment happy-dom
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { makeImageFile, makeTextFile, setupTestStore } from '@/test-utils/testStore'
import DropZone from './DropZone.vue'
import PrivacyNotice from './PrivacyNotice.vue'

let wrappers: VueWrapper[] = []
let disposers: Array<() => void> = []

function mountDropZone() {
  const context = setupTestStore({ concurrency: 1 })
  const wrapper = mount(DropZone)
  wrappers.push(wrapper)
  disposers.push(() => context.store.dispose())
  return { ...context, wrapper }
}

function dropFiles(element: Element, files: File[]): void {
  const event = new Event('drop', { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'dataTransfer', { value: { files } })
  element.dispatchEvent(event)
}

function pasteFiles(files: File[]): void {
  const event = new Event('paste', { cancelable: true })
  Object.defineProperty(event, 'clipboardData', { value: { files } })
  window.dispatchEvent(event)
}

function selectFiles(input: HTMLInputElement, files: File[]): void {
  Object.defineProperty(input, 'files', { value: files, configurable: true })
  input.dispatchEvent(new Event('change', { bubbles: true }))
}

afterEach(() => {
  for (const wrapper of wrappers) wrapper.unmount()
  for (const dispose of disposers) dispose()
  wrappers = []
  disposers = []
})

describe('PrivacyNotice', () => {
  it('renders the local-processing privacy statement', () => {
    const wrapper = mount(PrivacyNotice)
    wrappers.push(wrapper)
    const text = wrapper.text()
    expect(text).toContain('本地')
    expect(text).toContain('不会上传到服务器')
  })
})

describe('DropZone', () => {
  it('adds a task when a supported image is dropped', async () => {
    const { store, workers, wrapper } = mountDropZone()
    const zone = wrapper.find('[data-testid="dropzone"]').element

    dropFiles(zone, [makeImageFile('photo.jpg')])
    await flushPromises()

    expect(store.tasks.map((task) => task.name)).toEqual(['photo.jpg'])
    expect(workers[0]?.requests).toHaveLength(1)
    expect(wrapper.find('[data-testid="rejection-list"]').exists()).toBe(false)
  })

  it('renders the rejection reason for an unsupported file', async () => {
    const { store, wrapper } = mountDropZone()
    const zone = wrapper.find('[data-testid="dropzone"]').element

    dropFiles(zone, [makeImageFile('ok.jpg'), makeTextFile('notes.txt')])
    await flushPromises()

    expect(store.tasks.map((task) => task.name)).toEqual(['ok.jpg'])
    const items = wrapper.findAll('[data-testid="rejection-item"]')
    expect(items).toHaveLength(1)
    expect(items[0]?.text()).toContain('notes.txt')
    expect(items[0]?.text()).toContain('不支持的格式')
  })

  it('ignores dropped non-file content', async () => {
    const { store, wrapper } = mountDropZone()
    const zone = wrapper.find('[data-testid="dropzone"]').element

    dropFiles(zone, [])
    await flushPromises()

    expect(store.tasks).toEqual([])
    expect(wrapper.find('[data-testid="rejection-list"]').exists()).toBe(false)
  })

  it('adds a task when image files are pasted from the clipboard', async () => {
    const { store, wrapper } = mountDropZone()

    pasteFiles([makeImageFile('pasted.png', 'png')])
    await flushPromises()

    expect(store.tasks.map((task) => task.name)).toEqual(['pasted.png'])
    expect(wrapper.find('[data-testid="rejection-list"]').exists()).toBe(false)
  })

  it('ignores paste events without files', async () => {
    const { store } = mountDropZone()
    pasteFiles([])
    await flushPromises()
    expect(store.tasks).toEqual([])
  })

  it('adds tasks when files are chosen through the file input', async () => {
    const { store, wrapper } = mountDropZone()
    const input = wrapper.find('[data-testid="file-input"]').element as HTMLInputElement

    selectFiles(input, [makeImageFile('one.jpg'), makeImageFile('two.png', 'png')])
    await flushPromises()

    expect(store.tasks.map((task) => task.name)).toEqual(['one.jpg', 'two.png'])
  })

  it('opens the hidden file picker when the drop zone is clicked', () => {
    const { wrapper } = mountDropZone()
    const input = wrapper.find('[data-testid="file-input"]').element as HTMLInputElement
    const clickSpy = vi.spyOn(input, 'click').mockImplementation(() => {})

    void wrapper.find('[data-testid="dropzone"]').trigger('click')

    expect(clickSpy).toHaveBeenCalledTimes(1)
  })
})
