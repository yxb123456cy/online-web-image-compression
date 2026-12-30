import { processImage } from '../engine'
import type { WorkerRequest, WorkerResponse } from './protocol'

interface WorkerScope {
  addEventListener(type: 'message', listener: (event: MessageEvent<WorkerRequest>) => void): void
  postMessage(message: WorkerResponse): void
}

const scope = self as unknown as WorkerScope

function readableError(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  return '图片处理失败'
}

async function handleRequest(request: WorkerRequest): Promise<void> {
  try {
    const result = await processImage(request.data, request.inputFormat, request.settings)
    scope.postMessage({ taskId: request.taskId, generation: request.generation, ok: true, result })
  } catch (error) {
    scope.postMessage({
      taskId: request.taskId,
      generation: request.generation,
      ok: false,
      error: readableError(error),
    })
  }
}

scope.addEventListener('message', (event) => {
  void handleRequest(event.data)
})
