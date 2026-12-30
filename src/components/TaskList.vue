<script setup lang="ts">
import { useCompressorStore } from '@/stores/compressor'
import TaskItem from './TaskItem.vue'

const store = useCompressorStore()
</script>

<template>
  <section data-testid="task-list" class="space-y-3">
    <header v-if="store.totalCount > 0" class="flex items-center justify-between">
      <h2 class="text-sm font-semibold text-slate-700">图片列表（{{ store.totalCount }}）</h2>
      <button
        type="button"
        data-testid="clear-all-button"
        class="rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-100"
        @click="store.clearAll()"
      >
        清空全部
      </button>
    </header>

    <ul v-if="store.tasks.length > 0" class="space-y-2">
      <li v-for="task in store.tasks" :key="task.id">
        <TaskItem :task="task" />
      </li>
    </ul>
    <p
      v-else
      data-testid="task-list-empty"
      class="rounded-lg border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500"
    >
      还没有添加图片，拖入、粘贴或点击上方区域选择图片。
    </p>
  </section>
</template>
