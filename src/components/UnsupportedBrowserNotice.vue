<script setup lang="ts">
import { checkCapabilities } from '@/core/capabilities'

const report = checkCapabilities()
const missingText = report.missing.join('、')
</script>

<template>
  <div
    v-if="!report.supported"
    role="alert"
    class="mx-auto mb-4 max-w-3xl rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
  >
    当前浏览器不支持图片压缩所需的特性（{{ missingText }}）。请升级到最新版本的 Chrome、Edge、Firefox 或
    Safari 后再试。
  </div>
</template>
