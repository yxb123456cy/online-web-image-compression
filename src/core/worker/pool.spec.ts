import { describe, expect, it } from 'vitest'

import {
  CompressorPool,
  clampConcurrency,
  type WorkerErrorListener,
  type WorkerLike,
  type WorkerMessageListener,
} from './pool'
import type { WorkerRequest, WorkerResponse } from './protocol'

class FakeWorker implements WorkerLike {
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

  emitError(): void {
    for (const listener of this.errorListeners) {
      listener({} as ErrorEvent)
    }
  }
}

function makeTask(taskId: string, generation = 1): WorkerRequest {
  return {
    taskId,
    generation,
    data: new Blob(['input']),
    inputFormat: 'png',
    settings: { format: 'original', quality: 80, maxWidth: null, maxHeight: null },
  }
}

function successFor(request: WorkerRequest): WorkerResponse {
  return {
    taskId: request.taskId,
    generation: request.generation,
    ok: true,
    result: {
      blob: new Blob(['result'], { type: 'image/png' }),
      size: 6,
      width: 1,
      height: 1,
      format: 'png',
    },
  }
}

function setup(concurrency: number, onStart?: (taskId: string, generation: number) => void) {
  const workers: FakeWorker[] = []
  const results: WorkerResponse[] = []
  const pool = new CompressorPool({
    concurrency,
    createWorker: () => {
      const worker = new FakeWorker()
      workers.push(worker)
      return worker
    },
    onStart,
    onResult: (response) => results.push(response),
  })
  return { pool, workers, results }
}

describe('clampConcurrency', () => {
  it('clamps missing or invalid core counts to 1', () => {
    expect(clampConcurrency(undefined)).toBe(1)
    expect(clampConcurrency(0)).toBe(1)
    expect(clampConcurrency(1)).toBe(1)
  })

  it('keeps 2..4 and caps larger counts at 4', () => {
    expect(clampConcurrency(2)).toBe(2)
    expect(clampConcurrency(3)).toBe(3)
    expect(clampConcurrency(4)).toBe(4)
    expect(clampConcurrency(8)).toBe(4)
    expect(clampConcurrency(64)).toBe(4)
  })
})

describe('CompressorPool', () => {
  it('reports when each task is dispatched to a worker', () => {
    const started: Array<[string, number]> = []
    const { pool, workers } = setup(1, (taskId, generation) => started.push([taskId, generation]))

    pool.enqueue(makeTask('t1', 1))
    pool.enqueue(makeTask('t2', 1))
    expect(started).toEqual([['t1', 1]])

    workers[0]?.respond(successFor(workers[0].requests[0]!))
    expect(started).toEqual([
      ['t1', 1],
      ['t2', 1],
    ])
  })

  it('never exceeds the concurrency limit and processes queued tasks in order', () => {
    const { pool, workers, results } = setup(2)

    for (const id of ['t1', 't2', 't3', 't4', 't5']) pool.enqueue(makeTask(id))

    expect(pool.concurrency).toBe(2)
    expect(workers).toHaveLength(2)
    expect(pool.activeCount).toBe(2)
    expect(pool.queueLength).toBe(3)
    expect(workers[0]?.requests.map((r) => r.taskId)).toEqual(['t1'])
    expect(workers[1]?.requests.map((r) => r.taskId)).toEqual(['t2'])

    // t1 finishes on worker 0, which then receives the next queued task.
    workers[0]?.respond(successFor(workers[0].requests[0]!))
    expect(results.map((r) => r.taskId)).toEqual(['t1'])
    expect(workers[0]?.requests.map((r) => r.taskId)).toEqual(['t1', 't3'])
    expect(workers[1]?.requests.map((r) => r.taskId)).toEqual(['t2'])
    expect(pool.activeCount).toBe(2)
    expect(pool.queueLength).toBe(2)

    workers[1]?.respond(successFor(workers[1].requests[0]!))
    workers[0]?.respond(successFor(workers[0].requests[1]!))
    workers[1]?.respond(successFor(workers[1].requests[1]!))
    workers[0]?.respond(successFor(workers[0].requests[2]!))

    expect(results.map((r) => r.taskId)).toEqual(['t1', 't2', 't3', 't4', 't5'])
    expect(workers).toHaveLength(2)
    expect(pool.activeCount).toBe(0)
    expect(pool.queueLength).toBe(0)
  })

  it('delivers worker failure responses', () => {
    const { pool, workers, results } = setup(1)
    pool.enqueue(makeTask('t1'))
    workers[0]?.respond({ taskId: 't1', generation: 1, ok: false, error: '编码失败' })
    expect(results).toEqual([{ taskId: 't1', generation: 1, ok: false, error: '编码失败' }])
    expect(pool.activeCount).toBe(0)
  })

  it('discards a stale in-flight result when a newer generation is enqueued', () => {
    const { pool, workers, results } = setup(1)

    pool.enqueue(makeTask('a', 1))
    pool.enqueue(makeTask('a', 2))
    expect(pool.queueLength).toBe(1)

    const staleRequest = workers[0]?.requests[0]
    expect(staleRequest).toBeDefined()
    workers[0]?.respond(successFor(staleRequest!))
    expect(results).toEqual([])
    // The worker is free again and now runs the newer generation.
    expect(workers[0]?.requests.map((r) => [r.taskId, r.generation])).toEqual([
      ['a', 1],
      ['a', 2],
    ])

    const freshRequest = workers[0]?.requests[1]
    expect(freshRequest).toBeDefined()
    workers[0]?.respond(successFor(freshRequest!))
    expect(results).toHaveLength(1)
    expect(results[0]).toMatchObject({ taskId: 'a', generation: 2, ok: true })
  })

  it('replaces a queued task when the same task id is enqueued with a newer generation', () => {
    const { pool, workers, results } = setup(1)

    pool.enqueue(makeTask('a', 1))
    pool.enqueue(makeTask('b', 1))
    pool.enqueue(makeTask('b', 2))
    expect(pool.queueLength).toBe(1)

    workers[0]?.respond(successFor(workers[0].requests[0]!))
    expect(workers[0]?.requests[1]).toMatchObject({ taskId: 'b', generation: 2 })

    workers[0]?.respond(successFor(workers[0].requests[1]!))
    expect(results.map((r) => [r.taskId, r.generation])).toEqual([
      ['a', 1],
      ['b', 2],
    ])
  })

  it('discards the result of a cancelled in-flight task and continues with the queue', () => {
    const { pool, workers, results } = setup(1)

    pool.enqueue(makeTask('a'))
    pool.enqueue(makeTask('b'))
    pool.cancel('a')

    workers[0]?.respond(successFor(workers[0].requests[0]!))
    expect(results).toEqual([])
    expect(workers[0]?.requests.map((r) => r.taskId)).toEqual(['a', 'b'])

    workers[0]?.respond(successFor(workers[0].requests[1]!))
    expect(results.map((r) => r.taskId)).toEqual(['b'])
  })

  it('removes a cancelled task that is still waiting in the queue', () => {
    const { pool, workers, results } = setup(1)

    pool.enqueue(makeTask('a'))
    pool.enqueue(makeTask('b'))
    pool.enqueue(makeTask('c'))
    pool.cancel('b')
    expect(pool.queueLength).toBe(1)

    workers[0]?.respond(successFor(workers[0].requests[0]!))
    expect(workers[0]?.requests[1]?.taskId).toBe('c')
    workers[0]?.respond(successFor(workers[0].requests[1]!))
    expect(results.map((r) => r.taskId)).toEqual(['a', 'c'])
  })

  it('fails the current task and recovers with a fresh worker after a worker error', () => {
    const { pool, workers, results } = setup(1)

    pool.enqueue(makeTask('a'))
    pool.enqueue(makeTask('b'))
    workers[0]?.emitError()

    expect(workers[0]?.terminated).toBe(true)
    expect(results).toHaveLength(1)
    expect(results[0]).toMatchObject({ taskId: 'a', generation: 1, ok: false })
    if (results[0] && !results[0].ok) {
      expect(results[0].error).toContain('线程异常')
    }

    // A new worker was spawned and picked up the queued task.
    expect(workers).toHaveLength(2)
    expect(workers[1]?.requests.map((r) => r.taskId)).toEqual(['b'])
    workers[1]?.respond(successFor(workers[1].requests[0]!))
    expect(results[1]).toMatchObject({ taskId: 'b', ok: true })
  })

  it('drops the error of a cancelled task without delivering a result', () => {
    const { pool, workers, results } = setup(1)
    pool.enqueue(makeTask('a'))
    pool.enqueue(makeTask('b'))
    pool.cancel('a')
    workers[0]?.emitError()

    expect(results).toEqual([])
    expect(workers).toHaveLength(2)
    expect(workers[1]?.requests.map((r) => r.taskId)).toEqual(['b'])
  })

  it('terminates workers and drops pending work on dispose', () => {
    const { pool, workers, results } = setup(2)
    pool.enqueue(makeTask('a'))
    pool.enqueue(makeTask('b'))
    pool.enqueue(makeTask('c'))

    pool.dispose()
    expect(workers.every((worker) => worker.terminated)).toBe(true)
    expect(pool.queueLength).toBe(0)

    workers[0]?.respond(successFor(workers[0].requests[0]!))
    expect(results).toEqual([])

    pool.enqueue(makeTask('d'))
    expect(workers).toHaveLength(2)
    expect(pool.queueLength).toBe(0)
  })
})
