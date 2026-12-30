<script setup lang="ts">
import { computed } from 'vue'

import { formatBytes, formatSavings } from '@/core/display'
import { downloadSingleResult } from '@/core/download'
import { formatLabel } from '@/core/format'
import { computeSavings } from '@/core/sizing'
import { useCompressorStore, type Task, type TaskStatus } from '@/stores/compressor'

const STATUS_LABELS: Record<TaskStatus, string> = {
  queued: '等待中',
  processing: '处理中',
  done: '已完成',
  error: '失败',
}

const props = defineProps<{ task: Task }>()
const store = useCompressorStore()

const canDownload = computed(() => props.task.status === 'done' && props.task.result !== null)
const isSelected = computed(() => store.selectedTaskId === props.task.id)
const savingsText = computed(() => {
  if (!props.task.result) return ''
  return formatSavings(computeSavings(props.task.originalSize, props.task.result.size))
})

function onSelect(): void {
  if (canDownload.value) store.selectTask(props.task.id)
}

function onDownload(): void {
  const result = props.task.result
  if (!result) return
  downloadSingleResult({
    originalName: props.task.name,
    blob: result.blob,
    format: result.format,
  })
}
</script>

<template>
  <article
    data-testid="task-item"
    :data-status="task.status"
    class="cursor-pointer rounded-lg border p-3 transition-colors"
    :class="isSelected ? 'border-blue-500 bg-blue-50/60' : 'border-slate-200 bg-white hover:bg-slate-50'"
    :aria-current="isSelected ? 'true' : undefined"
    @click="onSelect"
  >
    <div class="flex items-center justify-between gap-2">
      <p data-testid="task-name" class="truncate text-sm font-medium text-slate-800" :title="task.name">
        {{ task.name }}
      </p>
      <span
        data-testid="task-status"
        class="shrink-0 rounded-full px-2 py-0.5 text-xs"
        :class="{
          'bg-slate-100 text-slate-600': task.status === 'queued',
          'bg-blue-100 text-blue-700': task.status === 'processing',
          'bg-emerald-100 text-emerald-700': task.status === 'done',
          'bg-red-100 text-red-700': task.status === 'error',
        }"
      >
        {{ STATUS_LABELS[task.status] }}
      </span>
    </div>

    <p
      v-if="task.status === 'processing'"
      data-testid="processing-indicator"
      class="mt-2 animate-pulse text-xs text-blue-600"
    >
      正在处理中…
    </p>

    <dl
      v-if="canDownload && task.result"
      data-testid="task-summary"
      class="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-slate-600"
    >
      <div class="flex justify-between">
        <dt>原大小</dt>
        <dd data-testid="original-size">{{ formatBytes(task.originalSize) }}</dd>
      </div>
      <div class="flex justify-between">
        <dt>压缩后</dt>
        <dd data-testid="output-size">{{ formatBytes(task.result.size) }}</dd>
      </div>
      <div class="flex justify-between">
        <dt>体积变化</dt>
        <dd data-testid="savings">{{ savingsText }}</dd>
      </div>
      <div class="flex justify-between">
        <dt>尺寸</dt>
        <dd data-testid="output-dimensions">{{ task.result.width }}x{{ task.result.height }}</dd>
      </div>
      <div class="flex justify-between">
        <dt>格式</dt>
        <dd data-testid="output-format">{{ formatLabel(task.result.format) }}</dd>
      </div>
    </dl>

    <p v-if="task.status === 'error'" data-testid="task-error" class="mt-2 text-xs text-red-600" role="alert">
      {{ task.error }}
    </p>

    <div class="mt-3 flex gap-2">
      <button
        v-if="canDownload"
        type="button"
        data-testid="download-button"
        class="rounded-md bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700"
        @click.stop="onDownload"
      >
        下载
      </button>
      <button
        v-if="task.status === 'error'"
        type="button"
        data-testid="retry-button"
        class="rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-100"
        @click.stop="store.retryTask(task.id)"
      >
        重试
      </button>
      <button
        type="button"
        data-testid="remove-button"
        class="rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-100"
        @click.stop="store.removeTask(task.id)"
      >
        移除
      </button>
    </div>
  </article>
</template>
