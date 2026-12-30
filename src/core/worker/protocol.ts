import type { CompressionResult, CompressionSettings, ImageFormat } from '../types'

/** Request sent to a compression worker. */
export interface WorkerRequest {
  taskId: string
  generation: number
  data: Blob
  inputFormat: ImageFormat
  settings: CompressionSettings
}

/** Successful response from a compression worker. */
export interface WorkerSuccess {
  taskId: string
  generation: number
  ok: true
  result: CompressionResult
}

/** Failed response from a compression worker, with a readable error message. */
export interface WorkerFailure {
  taskId: string
  generation: number
  ok: false
  error: string
}

/** Response returned by a compression worker for one request. */
export type WorkerResponse = WorkerSuccess | WorkerFailure
