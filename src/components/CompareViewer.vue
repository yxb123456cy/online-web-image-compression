<script setup lang="ts">
import { computed, ref } from 'vue'

import { formatLabel } from '@/core/format'
import { useCompressorStore } from '@/stores/compressor'

type CompareMode = 'side-by-side' | 'slider'

const store = useCompressorStore()
const mode = ref<CompareMode>('side-by-side')
const sliderPosition = ref(50)

const task = computed(() => store.selectedTask)
const showCompare = computed(
  () => task.value !== null && task.value.status === 'done' && task.value.result !== null,
)
// The compressed result is revealed from the left up to the slider position:
// at 100 the full compressed image is visible, at 0 the full original.
const resultClipStyle = computed(() => ({
  clipPath: `inset(0 ${100 - sliderPosition.value}% 0 0)`,
}))
</script>

<template>
  <section
    v-if="showCompare && task && task.result"
    data-testid="compare-viewer"
    class="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
  >
    <header class="flex flex-wrap items-center justify-between gap-2">
      <div class="min-w-0">
        <h2 data-testid="compare-title" class="truncate text-sm font-semibold text-slate-800">
          {{ task.name }}
        </h2>
        <p class="text-xs text-slate-500">
          原图 {{ formatLabel(task.inputFormat) }} → 压缩后
          {{ formatLabel(task.result.format) }} · {{ task.result.width }}x{{ task.result.height }}
        </p>
      </div>
      <div
        role="group"
        aria-label="对比模式"
        class="flex shrink-0 overflow-hidden rounded-md border border-slate-300 text-xs"
      >
        <button
          type="button"
          data-testid="mode-side-by-side"
          class="px-3 py-1.5"
          :class="mode === 'side-by-side' ? 'bg-blue-600 text-white' : 'bg-white text-slate-600'"
          :aria-pressed="mode === 'side-by-side'"
          @click="mode = 'side-by-side'"
        >
          并排对比
        </button>
        <button
          type="button"
          data-testid="mode-slider"
          class="px-3 py-1.5"
          :class="mode === 'slider' ? 'bg-blue-600 text-white' : 'bg-white text-slate-600'"
          :aria-pressed="mode === 'slider'"
          @click="mode = 'slider'"
        >
          滑块对比
        </button>
      </div>
    </header>

    <div v-if="mode === 'side-by-side'" data-testid="side-by-side" class="grid grid-cols-2 gap-3">
      <figure class="min-w-0">
        <div class="flex h-64 w-full items-center justify-center overflow-hidden rounded-md bg-slate-100">
          <img
            :src="task.originalUrl"
            alt="原图"
            data-testid="original-image"
            class="h-full w-full object-contain"
          />
        </div>
        <figcaption data-testid="original-label" class="mt-1 text-center text-xs text-slate-500">
          原图
        </figcaption>
      </figure>
      <figure class="min-w-0">
        <div class="flex h-64 w-full items-center justify-center overflow-hidden rounded-md bg-slate-100">
          <img
            :src="task.result.url"
            alt="压缩后"
            data-testid="result-image"
            class="h-full w-full object-contain"
          />
        </div>
        <figcaption data-testid="result-label" class="mt-1 text-center text-xs text-slate-500">
          压缩后
        </figcaption>
      </figure>
    </div>

    <div v-else data-testid="slider-view" class="space-y-2">
      <div class="relative h-64 w-full overflow-hidden rounded-md bg-slate-100">
        <img
          :src="task.originalUrl"
          alt="原图"
          data-testid="slider-original-layer"
          class="absolute inset-0 h-full w-full object-contain"
        />
        <img
          :src="task.result.url"
          alt="压缩后"
          data-testid="slider-result-layer"
          class="absolute inset-0 h-full w-full object-contain"
          :style="resultClipStyle"
        />
        <div
          data-testid="slider-divider"
          class="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-blue-600"
          :style="{ left: `${sliderPosition}%` }"
        ></div>
      </div>
      <input
        v-model.number="sliderPosition"
        data-testid="compare-slider"
        type="range"
        min="0"
        max="100"
        step="1"
        aria-label="对比分割线位置"
        class="w-full accent-blue-600"
      />
    </div>
  </section>

  <section
    v-else
    data-testid="compare-empty"
    class="flex h-64 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 text-center text-sm text-slate-500"
  >
    选择一张已完成的图片查看压缩前后的对比效果
  </section>
</template>
