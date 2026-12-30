<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

import { rejectionMessage } from '@/core/validate'
import { useCompressorStore } from '@/stores/compressor'

interface RejectionNotice {
  key: string
  fileName: string
  message: string
}

const store = useCompressorStore()
const inputRef = ref<HTMLInputElement | null>(null)
const isDragging = ref(false)
const rejections = ref<RejectionNotice[]>([])
let noticeCounter = 0

function openPicker(): void {
  inputRef.value?.click()
}

async function submit(files: File[]): Promise<void> {
  if (files.length === 0) return
  const rejected = await store.addFiles(files)
  rejections.value = rejected.map((item) => {
    noticeCounter += 1
    return {
      key: `rejection-${noticeCounter}`,
      fileName: item.file.name,
      message: rejectionMessage(item.reason),
    }
  })
}

function onDragOver(): void {
  isDragging.value = true
}

function onDragLeave(): void {
  isDragging.value = false
}

function onDrop(event: DragEvent): void {
  isDragging.value = false
  const files = event.dataTransfer?.files
  if (!files || files.length === 0) return
  void submit(Array.from(files))
}

function onInputChange(event: Event): void {
  const input = event.target as HTMLInputElement
  const files = input.files ? Array.from(input.files) : []
  input.value = ''
  void submit(files)
}

function onPaste(event: ClipboardEvent): void {
  const files = event.clipboardData?.files
  if (!files || files.length === 0) return
  event.preventDefault()
  void submit(Array.from(files))
}

onMounted(() => {
  window.addEventListener('paste', onPaste)
})

onBeforeUnmount(() => {
  window.removeEventListener('paste', onPaste)
})
</script>

<template>
  <div class="space-y-3">
    <div
      data-testid="dropzone"
      role="button"
      tabindex="0"
      class="cursor-pointer rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors"
      :class="
        isDragging
          ? 'border-blue-500 bg-blue-50 text-blue-700'
          : 'border-slate-300 bg-white text-slate-600 hover:border-blue-400 hover:bg-slate-50'
      "
      @click="openPicker"
      @keydown.enter.prevent="openPicker"
      @keydown.space.prevent="openPicker"
      @dragover.prevent="onDragOver"
      @dragenter.prevent="onDragOver"
      @dragleave.prevent="onDragLeave"
      @drop.prevent="onDrop"
    >
      <input
        ref="inputRef"
        data-testid="file-input"
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp"
        class="hidden"
        @change="onInputChange"
        @click.stop
      />
      <p class="text-base font-medium">点击选择图片，或将图片拖到这里</p>
      <p class="mt-1 text-sm">也可以直接粘贴剪贴板中的图片（Ctrl+V）</p>
      <p class="mt-3 text-xs text-slate-400">
        支持 JPEG / PNG / WebP，单个文件不超过 50MB，可一次添加多张
      </p>
    </div>

    <ul
      v-if="rejections.length > 0"
      data-testid="rejection-list"
      role="alert"
      class="space-y-1 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
    >
      <li v-for="item in rejections" :key="item.key" data-testid="rejection-item">
        {{ item.fileName }}：{{ item.message }}
      </li>
    </ul>
  </div>
</template>
