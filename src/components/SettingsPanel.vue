<script setup lang="ts">
import { ref } from 'vue'

import type { OutputFormat } from '@/core/types'
import { useCompressorStore } from '@/stores/compressor'

const FORMAT_OPTIONS: ReadonlyArray<{ value: OutputFormat; label: string }> = [
  { value: 'original', label: '保持原格式' },
  { value: 'jpeg', label: 'JPEG' },
  { value: 'png', label: 'PNG' },
  { value: 'webp', label: 'WebP' },
]

const INVALID_DIMENSION = '请输入正整数（留空表示不限制）'

const store = useCompressorStore()

const maxWidthText = ref(store.settings.maxWidth === null ? '' : String(store.settings.maxWidth))
const maxHeightText = ref(store.settings.maxHeight === null ? '' : String(store.settings.maxHeight))
const maxWidthError = ref<string | null>(null)
const maxHeightError = ref<string | null>(null)

function onQualityInput(event: Event): void {
  const value = Number((event.target as HTMLInputElement).value)
  if (!Number.isFinite(value)) return
  store.settings.quality = Math.min(100, Math.max(1, Math.round(value)))
}

function parseDimension(raw: string): { value: number | null } | { error: string } {
  const text = raw.trim()
  if (text === '') return { value: null }
  if (!/^\d+$/.test(text) || Number(text) < 1) return { error: INVALID_DIMENSION }
  return { value: Number(text) }
}

function onMaxWidthInput(event: Event): void {
  const raw = (event.target as HTMLInputElement).value
  maxWidthText.value = raw
  const parsed = parseDimension(raw)
  if ('error' in parsed) {
    maxWidthError.value = parsed.error
    return
  }
  maxWidthError.value = null
  store.settings.maxWidth = parsed.value
}

function onMaxHeightInput(event: Event): void {
  const raw = (event.target as HTMLInputElement).value
  maxHeightText.value = raw
  const parsed = parseDimension(raw)
  if ('error' in parsed) {
    maxHeightError.value = parsed.error
    return
  }
  maxHeightError.value = null
  store.settings.maxHeight = parsed.value
}
</script>

<template>
  <section
    data-testid="settings-panel"
    class="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
  >
    <fieldset>
      <legend class="text-sm font-medium text-slate-700">输出格式</legend>
      <div class="mt-2 flex flex-wrap gap-2">
        <label
          v-for="option in FORMAT_OPTIONS"
          :key="option.value"
          class="flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm"
          :class="
            store.settings.format === option.value
              ? 'border-blue-500 bg-blue-50 text-blue-700'
              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
          "
        >
          <input
            type="radio"
            name="output-format"
            class="accent-blue-600"
            :value="option.value"
            :checked="store.settings.format === option.value"
            :data-testid="`format-${option.value}`"
            @change="store.settings.format = option.value"
          />
          <span>{{ option.label }}</span>
        </label>
      </div>
    </fieldset>

    <div>
      <label for="quality-slider" class="text-sm font-medium text-slate-700">压缩质量</label>
      <div class="mt-2 flex items-center gap-3">
        <input
          id="quality-slider"
          data-testid="quality-slider"
          type="range"
          min="1"
          max="100"
          step="1"
          class="flex-1 accent-blue-600"
          :value="store.settings.quality"
          @input="onQualityInput"
        />
        <output data-testid="quality-value" class="w-10 text-right text-sm tabular-nums">{{
          store.settings.quality
        }}</output>
      </div>
      <p class="mt-1 text-xs text-slate-400">仅对有损格式（JPEG、WebP）生效，PNG 为无损格式。</p>
    </div>

    <div class="grid gap-4 sm:grid-cols-2">
      <div>
        <label for="max-width" class="text-sm font-medium text-slate-700">最大宽度（像素）</label>
        <input
          id="max-width"
          data-testid="max-width"
          type="text"
          inputmode="numeric"
          placeholder="留空表示不限制"
          class="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
          :value="maxWidthText"
          @input="onMaxWidthInput"
        />
        <p
          v-if="maxWidthError"
          data-testid="max-width-error"
          role="alert"
          class="mt-1 text-xs text-red-600"
        >
          {{ maxWidthError }}
        </p>
      </div>
      <div>
        <label for="max-height" class="text-sm font-medium text-slate-700">最大高度（像素）</label>
        <input
          id="max-height"
          data-testid="max-height"
          type="text"
          inputmode="numeric"
          placeholder="留空表示不限制"
          class="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
          :value="maxHeightText"
          @input="onMaxHeightInput"
        />
        <p
          v-if="maxHeightError"
          data-testid="max-height-error"
          role="alert"
          class="mt-1 text-xs text-red-600"
        >
          {{ maxHeightError }}
        </p>
      </div>
    </div>
  </section>
</template>
