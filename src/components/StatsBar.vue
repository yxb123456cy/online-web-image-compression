<script setup lang="ts">
import { computed } from 'vue'

import { downloadAllResults, type DownloadableResult } from '@/core/download'
import { useCompressorStore } from '@/stores/compressor'

const store = useCompressorStore()

const downloadable = computed<DownloadableResult[]>(() =>
  store.doneTasks.map((task) => ({
    originalName: task.name,
    blob: task.result.blob,
    format: task.result.format,
  })),
)

function onDownloadAll(): void {
  void downloadAllResults(downloadable.value)
}
</script>

<template>
  <section
    data-testid="stats-bar"
    class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600"
  >
    <p data-testid="progress">
      已结束
      <span data-testid="progress-finished" class="font-semibold text-slate-800">{{
        store.finishedCount
      }}</span>
      /
      <span data-testid="progress-total" class="font-semibold text-slate-800">{{
        store.totalCount
      }}</span>
      <span data-testid="progress-breakdown" class="ml-2 text-xs text-slate-400">
        （已完成 {{ store.doneCount }}，失败 {{ store.errorCount }}，处理中 {{ store.processingCount }}）
      </span>
    </p>
    <button
      type="button"
      data-testid="download-all-button"
      class="rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
      :disabled="downloadable.length === 0"
      @click="onDownloadAll"
    >
      打包下载全部
    </button>
  </section>
</template>
