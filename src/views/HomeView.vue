<script setup lang="ts">
import { onBeforeUnmount } from 'vue'

import CompareViewer from '@/components/CompareViewer.vue'
import DropZone from '@/components/DropZone.vue'
import PrivacyNotice from '@/components/PrivacyNotice.vue'
import SettingsPanel from '@/components/SettingsPanel.vue'
import StatsBar from '@/components/StatsBar.vue'
import TaskList from '@/components/TaskList.vue'
import UnsupportedBrowserNotice from '@/components/UnsupportedBrowserNotice.vue'
import { checkCapabilities } from '@/core/capabilities'
import { useCompressorStore } from '@/stores/compressor'

const store = useCompressorStore()
const capabilities = checkCapabilities()

onBeforeUnmount(() => {
  store.dispose()
})
</script>

<template>
  <main class="mx-auto max-w-6xl space-y-6 px-4 py-8">
    <header class="space-y-2">
      <h1 class="text-3xl font-bold tracking-tight text-slate-900">在线图片压缩</h1>
      <p class="text-sm text-slate-600">
        支持 JPEG、PNG、WebP，多文件批量压缩，可调节质量与尺寸并对比压缩前后效果。
      </p>
      <PrivacyNotice />
    </header>

    <UnsupportedBrowserNotice />

    <div v-if="capabilities.supported" class="space-y-6">
      <DropZone />
      <SettingsPanel />
      <StatsBar />
      <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <TaskList />
        <CompareViewer />
      </div>
    </div>
  </main>
</template>
