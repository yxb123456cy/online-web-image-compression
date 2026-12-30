import type { WorkerRequest, WorkerResponse } from './protocol'

/** Listener signature for worker result messages. */
export type WorkerMessageListener = (event: MessageEvent<WorkerResponse>) => void

/** Listener signature for uncaught worker errors. */
export type WorkerErrorListener = (event: ErrorEvent) => void

/** Minimal worker surface used by the pool; injectable for tests. */
export interface WorkerLike {
  postMessage(message: WorkerRequest): void
  addEventListener(type: 'message', listener: WorkerMessageListener): void
  addEventListener(type: 'error', listener: WorkerErrorListener): void
  terminate(): void
}

export interface PoolOptions {
  /** Called for every result whose task and generation are still current. */
  onResult: (response: WorkerResponse) => void
  /** Called when a task is dispatched to a worker. */
  onStart?: (taskId: string, generation: number) => void
  /** Worker factory; defaults to a module Worker running compressor.worker.ts. */
  createWorker?: () => WorkerLike
  /** Max simultaneous workers; defaults to clamp(hardwareConcurrency || 1, 1, 4). */
  concurrency?: number
}

/** Clamp a core count into the allowed concurrency range of 1..4. */
export function clampConcurrency(cores: number | undefined): number {
  const value = cores && cores > 0 ? cores : 1
  return Math.min(Math.max(value, 1), 4)
}

function createBrowserWorker(): WorkerLike {
  return new Worker(new URL('./compressor.worker.ts', import.meta.url), {
    type: 'module',
  }) as unknown as WorkerLike
}

function defaultConcurrency(): number {
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : undefined
  return clampConcurrency(cores)
}

interface WorkerSlot {
  worker: WorkerLike
  busy: { taskId: string; generation: number } | null
}

/**
 * Pool of compression workers. Each worker runs one task at a time. Results
 * for a superseded generation or a cancelled/removed task are discarded.
 */
export class CompressorPool {
  private readonly onResult: (response: WorkerResponse) => void
  private readonly onStart: ((taskId: string, generation: number) => void) | undefined
  private readonly createWorker: () => WorkerLike
  private readonly maxConcurrency: number
  private readonly slots: WorkerSlot[] = []
  private readonly queue: WorkerRequest[] = []
  private readonly latestGeneration = new Map<string, number>()
  private disposed = false

  constructor(options: PoolOptions) {
    this.onResult = options.onResult
    this.onStart = options.onStart
    this.createWorker = options.createWorker ?? createBrowserWorker
    this.maxConcurrency = clampConcurrency(options.concurrency ?? defaultConcurrency())
  }

  /** Effective concurrency (number of workers that may run at once). */
  get concurrency(): number {
    return this.maxConcurrency
  }

  /** Tasks waiting for a free worker. */
  get queueLength(): number {
    return this.queue.length
  }

  /** Tasks currently being processed. */
  get activeCount(): number {
    return this.slots.filter((slot) => slot.busy !== null).length
  }

  /** Queue a task. A newer generation of the same task supersedes older ones. */
  enqueue(task: WorkerRequest): void {
    if (this.disposed) return
    this.latestGeneration.set(task.taskId, task.generation)
    this.removeQueued(task.taskId)
    this.queue.push(task)
    this.pump()
  }

  /** Cancel a task: drop it from the queue and discard any in-flight result. */
  cancel(taskId: string): void {
    this.latestGeneration.delete(taskId)
    this.removeQueued(taskId)
  }

  /** Terminate all workers and drop everything pending. */
  dispose(): void {
    this.disposed = true
    this.queue.length = 0
    this.latestGeneration.clear()
    for (const slot of this.slots) slot.worker.terminate()
    this.slots.length = 0
  }

  private removeQueued(taskId: string): void {
    for (let index = this.queue.length - 1; index >= 0; index--) {
      if (this.queue[index]?.taskId === taskId) this.queue.splice(index, 1)
    }
  }

  private pump(): void {
    if (this.disposed) return
    while (this.queue.length > 0) {
      let slot = this.slots.find((candidate) => candidate.busy === null)
      if (!slot) {
        if (this.slots.length >= this.maxConcurrency) return
        slot = this.spawnSlot()
      }
      const task = this.queue.shift()
      if (!task) return
      slot.busy = { taskId: task.taskId, generation: task.generation }
      this.onStart?.(task.taskId, task.generation)
      try {
        slot.worker.postMessage(task)
      } catch {
        slot.busy = null
        this.deliver({
          taskId: task.taskId,
          generation: task.generation,
          ok: false,
          error: '无法提交处理任务',
        })
      }
    }
  }

  private spawnSlot(): WorkerSlot {
    const worker = this.createWorker()
    const slot: WorkerSlot = { worker, busy: null }
    worker.addEventListener('message', (event) => this.handleMessage(slot, event.data))
    worker.addEventListener('error', () => this.handleWorkerError(slot))
    this.slots.push(slot)
    return slot
  }

  private handleMessage(slot: WorkerSlot, response: WorkerResponse): void {
    if (!slot.busy || slot.busy.taskId !== response.taskId) return
    slot.busy = null
    this.deliver(response)
    this.pump()
  }

  private handleWorkerError(slot: WorkerSlot): void {
    const busy = slot.busy
    slot.busy = null
    const index = this.slots.indexOf(slot)
    if (index >= 0) this.slots.splice(index, 1)
    slot.worker.terminate()
    if (busy) {
      this.deliver({
        taskId: busy.taskId,
        generation: busy.generation,
        ok: false,
        error: '图片处理线程异常，请重试',
      })
    }
    this.pump()
  }

  private deliver(response: WorkerResponse): void {
    if (this.disposed) return
    const current = this.latestGeneration.get(response.taskId)
    if (current === undefined || current !== response.generation) return
    this.latestGeneration.delete(response.taskId)
    this.onResult(response)
  }
}
