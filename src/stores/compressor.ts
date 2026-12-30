import { defineStore } from 'pinia'
import { computed, reactive, ref, watch } from 'vue'

import {
  DEFAULT_SETTINGS,
  type CompressionSettings,
  type ImageFormat,
  type RejectedFile,
} from '@/core/types'
import { detectFileFormat, validateFiles } from '@/core/validate'
import { CompressorPool, type WorkerLike } from '@/core/worker/pool'
import type { WorkerRequest, WorkerResponse } from '@/core/worker/protocol'

/** Lifecycle state of a single compression task. */
export type TaskStatus = 'queued' | 'processing' | 'done' | 'error'

/** Compressed result of a task, including its preview object URL. */
export interface TaskResult {
  blob: Blob
  size: number
  width: number
  height: number
  format: ImageFormat
  url: string
}

/** One input image tracked by the compressor store. */
export interface Task {
  id: string
  file: File
  name: string
  originalSize: number
  inputFormat: ImageFormat
  status: TaskStatus
  error: string | null
  result: TaskResult | null
  originalUrl: string
  generation: number
}

/** A task known to be done and to have a result. */
export type DoneTask = Task & { result: TaskResult }

/** Injectable dependencies (used by tests to replace workers, URLs and debounce timing). */
export interface CompressorStoreDeps {
  createWorker?: () => WorkerLike
  concurrency?: number
  debounceMs?: number
  createObjectURL?: (blob: Blob) => string
  revokeObjectURL?: (url: string) => void
}

/** Delay before re-processing every task after a compression setting changes. */
export const DEFAULT_DEBOUNCE_MS = 300

/**
 * Create the compressor store definition. The default `useCompressorStore`
 * uses the browser Worker, real object URLs and a 300ms settings debounce.
 */
export function defineCompressorStore(deps: CompressorStoreDeps = {}) {
  return defineStore('compressor', () => {
    const debounceMs = deps.debounceMs ?? DEFAULT_DEBOUNCE_MS
    const createUrl = deps.createObjectURL ?? ((blob: Blob) => URL.createObjectURL(blob))
    const revokeUrl = deps.revokeObjectURL ?? ((url: string) => URL.revokeObjectURL(url))

    const settings = ref<CompressionSettings>({ ...DEFAULT_SETTINGS })
    const tasks = ref<Task[]>([])
    const selectedTaskId = ref<string | null>(null)

    let pool: CompressorPool | null = null
    let reprocessTimer: ReturnType<typeof setTimeout> | null = null
    let idCounter = 0
    let generationCounter = 0

    const totalCount = computed(() => tasks.value.length)
    const doneCount = computed(() => tasks.value.filter((task) => task.status === 'done').length)
    const errorCount = computed(() => tasks.value.filter((task) => task.status === 'error').length)
    const processingCount = computed(
      () => tasks.value.filter((task) => task.status === 'processing').length,
    )
    const finishedCount = computed(() => doneCount.value + errorCount.value)
    const doneTasks = computed<DoneTask[]>(() =>
      tasks.value.filter((task): task is DoneTask => task.status === 'done' && task.result !== null),
    )
    const selectedTask = computed<Task | null>(
      () => tasks.value.find((task) => task.id === selectedTaskId.value) ?? null,
    )

    function findTask(taskId: string): Task | undefined {
      return tasks.value.find((task) => task.id === taskId)
    }

    function nextGeneration(): number {
      generationCounter += 1
      return generationCounter
    }

    function buildRequest(task: Task): WorkerRequest {
      return {
        taskId: task.id,
        generation: task.generation,
        data: task.file,
        inputFormat: task.inputFormat,
        settings: { ...settings.value },
      }
    }

    function ensureSelection(): void {
      if (selectedTaskId.value !== null && findTask(selectedTaskId.value)) return
      const firstDone = tasks.value.find((task) => task.status === 'done' && task.result !== null)
      selectedTaskId.value = firstDone ? firstDone.id : null
    }

    function handleResult(response: WorkerResponse): void {
      const task = findTask(response.taskId)
      if (!task || task.generation !== response.generation) return
      if (response.ok) {
        if (task.result) revokeUrl(task.result.url)
        const { blob, size, width, height, format } = response.result
        task.result = { blob, size, width, height, format, url: createUrl(blob) }
        task.error = null
        task.status = 'done'
      } else {
        if (task.result) {
          revokeUrl(task.result.url)
          task.result = null
        }
        task.error = response.error
        task.status = 'error'
      }
      ensureSelection()
    }

    function ensurePool(): CompressorPool {
      if (!pool) {
        pool = new CompressorPool({
          createWorker: deps.createWorker,
          concurrency: deps.concurrency,
          onStart: (taskId, generation) => {
            const task = findTask(taskId)
            if (task && task.generation === generation) task.status = 'processing'
          },
          onResult: handleResult,
        })
      }
      return pool
    }

    function clearReprocessTimer(): void {
      if (reprocessTimer !== null) {
        clearTimeout(reprocessTimer)
        reprocessTimer = null
      }
    }

    function reprocessAll(): void {
      if (tasks.value.length === 0) return
      const activePool = ensurePool()
      for (const task of tasks.value) {
        task.generation = nextGeneration()
        task.status = 'queued'
        task.error = null
        activePool.enqueue(buildRequest(task))
      }
    }

    watch(
      settings,
      () => {
        if (tasks.value.length === 0) return
        clearReprocessTimer()
        reprocessTimer = setTimeout(() => {
          reprocessTimer = null
          reprocessAll()
        }, debounceMs)
      },
      { deep: true, flush: 'sync' },
    )

    /** Validate files and create one task per accepted image; returns rejected files. */
    async function addFiles(files: readonly File[]): Promise<RejectedFile[]> {
      if (files.length === 0) return []
      const { accepted, rejected } = await validateFiles(files)
      const allRejected: RejectedFile[] = [...rejected]
      if (accepted.length === 0) return allRejected
      const activePool = ensurePool()

      for (const file of accepted) {
        const inputFormat = await detectFileFormat(file)
        if (!inputFormat) {
          allRejected.push({ file, reason: 'unsupported-format' })
          continue
        }
        idCounter += 1
        const task = reactive<Task>({
          id: `task-${idCounter}`,
          file,
          name: file.name,
          originalSize: file.size,
          inputFormat,
          status: 'queued',
          error: null,
          result: null,
          originalUrl: createUrl(file),
          generation: nextGeneration(),
        })
        tasks.value.push(task)
        activePool.enqueue(buildRequest(task))
      }
      return allRejected
    }

    /** Mark a task as the preview selection. */
    function selectTask(taskId: string): void {
      if (findTask(taskId)) selectedTaskId.value = taskId
    }

    /** Remove a task, cancel its work and release its image data/URLs. */
    function removeTask(taskId: string): void {
      const index = tasks.value.findIndex((task) => task.id === taskId)
      if (index < 0) return
      const task = tasks.value[index]
      if (!task) return
      pool?.cancel(taskId)
      revokeUrl(task.originalUrl)
      if (task.result) revokeUrl(task.result.url)
      tasks.value.splice(index, 1)
      if (selectedTaskId.value === taskId) selectedTaskId.value = null
      ensureSelection()
      if (tasks.value.length === 0) clearReprocessTimer()
    }

    /** Re-run a failed task with the current settings. */
    function retryTask(taskId: string): void {
      const task = findTask(taskId)
      if (!task || task.status !== 'error') return
      task.generation = nextGeneration()
      task.status = 'queued'
      task.error = null
      ensurePool().enqueue(buildRequest(task))
    }

    /** Remove every task and release all image data/URLs. */
    function clearAll(): void {
      clearReprocessTimer()
      for (const task of tasks.value) {
        pool?.cancel(task.id)
        revokeUrl(task.originalUrl)
        if (task.result) revokeUrl(task.result.url)
      }
      tasks.value = []
      selectedTaskId.value = null
    }

    /** Release everything when the workspace unmounts. */
    function dispose(): void {
      clearReprocessTimer()
      for (const task of tasks.value) {
        revokeUrl(task.originalUrl)
        if (task.result) revokeUrl(task.result.url)
      }
      pool?.dispose()
      pool = null
      tasks.value = []
      selectedTaskId.value = null
    }

    return {
      settings,
      tasks,
      selectedTaskId,
      totalCount,
      doneCount,
      errorCount,
      processingCount,
      finishedCount,
      doneTasks,
      selectedTask,
      addFiles,
      selectTask,
      removeTask,
      retryTask,
      clearAll,
      dispose,
    }
  })
}

/** Default store bound to the browser compression worker. */
export const useCompressorStore = defineCompressorStore()
