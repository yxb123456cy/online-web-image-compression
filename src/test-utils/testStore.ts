import { createPinia, setActivePinia } from 'pinia'
import { vi } from 'vitest'

import type { CompressionResult } from '@/core/types'
import type { WorkerErrorListener, WorkerLike, WorkerMessageListener } from '@/core/worker/pool'
import type { WorkerRequest, WorkerResponse } from '@/core/worker/protocol'
import { defineCompressorStore } from '@/stores/compressor'

/** Deterministic in-memory replacement for a compression Worker. */
export class FakeWorker implements WorkerLike {
  readonly requests: WorkerRequest[] = []
  terminated = false
  private messageListeners: WorkerMessageListener[] = []
  private errorListeners: WorkerErrorListener[] = []

  postMessage(message: WorkerRequest): void {
    this.requests.push(message)
  }

  addEventListener(type: 'message', listener: WorkerMessageListener): void
  addEventListener(type: 'error', listener: WorkerErrorListener): void
  addEventListener(
    type: 'message' | 'error',
    listener: WorkerMessageListener | WorkerErrorListener,
  ): void {
    if (type === 'message') {
      this.messageListeners.push(listener as WorkerMessageListener)
    } else {
      this.errorListeners.push(listener as WorkerErrorListener)
    }
  }

  terminate(): void {
    this.terminated = true
  }

  respond(response: WorkerResponse): void {
    for (const listener of this.messageListeners) {
      listener({ data: response } as MessageEvent<WorkerResponse>)
    }
  }

  respondSuccess(requestIndex: number, overrides: Partial<CompressionResult> = {}): void {
    const request = this.requests[requestIndex]
    if (!request) throw new Error(`No request at index ${requestIndex}`)
    this.respond({
      taskId: request.taskId,
      generation: request.generation,
      ok: true,
      result: {
        blob: new Blob(['output']),
        size: 6,
        width: 100,
        height: 50,
        format: request.inputFormat,
        ...overrides,
      },
    })
  }

  respondFailure(requestIndex: number, error = '无法解码图片'): void {
    const request = this.requests[requestIndex]
    if (!request) throw new Error(`No request at index ${requestIndex}`)
    this.respond({ taskId: request.taskId, generation: request.generation, ok: false, error })
  }

  emitError(): void {
    for (const listener of this.errorListeners) {
      listener({} as ErrorEvent)
    }
  }
}

export interface TestStoreOptions {
  concurrency?: number
  debounceMs?: number
}

/** Create a fresh Pinia instance with a compressor store wired to fake workers. */
export function setupTestStore(options: TestStoreOptions = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const workers: FakeWorker[] = []
  let urlCounter = 0
  const createObjectURL = vi.fn((_blob: Blob) => `blob:mock-${(urlCounter += 1)}`)
  const revokeObjectURL = vi.fn((_url: string) => {})
  const useStore = defineCompressorStore({
    createWorker: () => {
      const worker = new FakeWorker()
      workers.push(worker)
      return worker
    },
    concurrency: options.concurrency ?? 1,
    debounceMs: options.debounceMs ?? 300,
    createObjectURL,
    revokeObjectURL,
  })
  const store = useStore()
  return { store, workers, createObjectURL, revokeObjectURL, pinia }
}

const JPEG_HEADER = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]
const PNG_HEADER = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

/** Build a small fake image File with valid magic bytes. */
export function makeImageFile(name: string, kind: 'jpeg' | 'png' = 'jpeg', size = 16): File {
  const content = new Uint8Array(size)
  content.set(kind === 'jpeg' ? JPEG_HEADER : PNG_HEADER)
  const type = kind === 'jpeg' ? 'image/jpeg' : 'image/png'
  return new File([content], name, { type })
}

/** Build a text File that validation rejects as unsupported format. */
export function makeTextFile(name = 'notes.txt'): File {
  return new File([new TextEncoder().encode('just text')], name, { type: 'text/plain' })
}
