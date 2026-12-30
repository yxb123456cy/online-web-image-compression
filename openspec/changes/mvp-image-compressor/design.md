# Design

## Context

项目当前是 create-vue 模板（Vue 3.5 + Vite 8 + TS 6 + Pinia 4 + vue-router 5），尚无业务代码。动机与范围见 `proposal.md`，行为契约见 `specs/`。关键约束：

- 纯浏览器端处理、静态部署到 Vercel，无服务端接口；Vercel Functions 默认请求体上限 4.5MB，因此不采用服务端处理。
- 输入格式仅 JPEG / PNG / WebP；输出格式为保持原格式 / JPEG / PNG / WebP；MVP 不支持 AVIF。
- 项目已配置 oxlint + ESLint + oxfmt，尚无测试运行器。
- 样式统一使用 Tailwind CSS v4。

## Goals / Non-Goals

**Goals:**

- 建立与框架无关的图片处理核心（格式识别、校验、解码、缩放、编码、打包），便于单测与后续扩展（如 AVIF）。
- 压缩计算在 Web Worker 中执行，主线程只负责 UI，保证多文件批量时界面仍然流畅。
- 编解码器 WASM 按输出格式按需加载，不进入首屏主包。
- 结果、预览、下载与当前设置始终保持一致。

**Non-Goals:**

- 不实现 AVIF / HEIC / GIF 动图、目标大小压缩、预设方案、PWA、i18n。
- 不兼容旧版浏览器（不支持 OffscreenCanvas / createImageBitmap 的浏览器显示不支持提示）。
- 不做任务状态持久化（刷新即清空），不提供撤销/历史记录。

## Decisions

### D1: 解码用浏览器原生能力，编码用 @jsquash WASM

- **解码 + 方向校正**：`createImageBitmap(file, { imageOrientation: 'from-image' })`。现代浏览器在解码时自动按 EXIF Orientation 旋正（覆盖全部 8 种方向，含镜像），且输出的位图只含像素、天然剥离 EXIF/GPS 等全部元数据。
- **缩放**：在 `OffscreenCanvas` 上用 `drawImage` 以 `imageSmoothingQuality = 'high'` 绘制到目标尺寸；目标尺寸按最大宽高约束等比计算、不放大、取整并至少 1px。
- **编码**：用 `@jsquash/jpeg`（mozjpeg）、`@jsquash/png`、`@jsquash/webp` 的 `encode`，输入为 `ImageData`。PNG 输出再经 `@jsquash/oxipng`（level 2）做无损优化。
- **备选**：用 `@jsquash/*` 的 decode + `@jsquash/rotate` 手工处理方向与 EXIF 解析——需要引入额外 EXIF 解析库并处理 8 种方向的镜像/旋转组合，代码量和出错面更大；且 @jsquash/avif 解包体积大。原生解码零额外依赖、方向处理更可靠。
- **代价**：要求浏览器支持 `createImageBitmap` + `OffscreenCanvas`（Chrome/Edge 69+、Firefox 105+、Safari 16.4+）。在能力不足时入口处提示“当前浏览器不支持”。

### D2: Web Worker 池，按格式动态加载编码器

- 每个 Worker 同时处理 1 个任务；池大小 = `clamp(navigator.hardwareConcurrency || 1, 1, 4)`，天然满足并发上限（spec `batch-processing`）。
- Worker 协议使用普通 `postMessage` 的请求/响应消息（带 `taskId` 与 `generation`），不引入 Comlink 等 RPC 库。
- 编码器在 Worker 内用动态 `import()` 按输出格式加载：`@jsquash/jpeg/encode`、`@jsquash/png/encode`、`@jsquash/webp/encode`、`@jsquash/oxipng`，Vite 会为每个编解码器生成独立 chunk 与 WASM 资源，只在用户实际选择该输出格式时才下载。
- 取消/移除处理中的任务：不强制终止 Worker（WASM 编码不可中断），任务被标记为移除后，结果返回时直接丢弃并释放 `ImageBitmap`/Blob。
- 每完成一个任务调用 `bitmap.close()`，及时释放大图内存。

### D3: Vite 与 WASM 集成

- `vite.config.ts` 增加 `@tailwindcss/vite` 插件。
- 按 @jsquash 要求配置：`assetsInclude: ['**/*.wasm']`，并在 `optimizeDeps.exclude` 中排除 `@jsquash/jpeg`、`@jsquash/png`、`@jsquash/webp`、`@jsquash/oxipng`，避免 dev 预打包破坏 wasm 路径。
- Worker 使用 `new Worker(new URL('./compressor.worker.ts', import.meta.url), { type: 'module' })`。

### D4: 状态管理集中在单个 Pinia store

- `src/stores/compressor.ts` 持有：
  - `settings: { format: 'original' | 'jpeg' | 'png' | 'webp'; quality: number; maxWidth: number | null; maxHeight: number | null }`，默认 `{ format: 'original', quality: 80, maxWidth: null, maxHeight: null }`。
  - `tasks: Task[]`，任务模型：`{ id, file: File, name, originalSize, status: 'queued' | 'processing' | 'done' | 'error', error?, result?: { blob, size, width, height, format, url }, originalUrl, removed }`。
  - `selectedTaskId`、全局进度派生值（总数、完成数、失败数）。
- **设置变化时重算**：`settings` 的修改触发 300ms 防抖的 `reprocessAll()`——为每个任务生成新的 `generation`，所有任务重新入队（使用当前设置）。旧 `generation` 的结果返回时丢弃。重处理期间任务显示为处理中；新结果到达后替换旧的 object URL 并 `revokeObjectURL` 旧资源。
- **文件输入**：`addFiles(files)` 调用 `core/validate` 逐个校验，合法文件创建任务并入队（通知 Worker 池），非法文件通过返回的拒绝列表在界面显示 toast/提示。
- **Object URL 生命周期**：原图预览 URL 在任务创建时生成，结果 URL 在结果到达时生成；移除任务、清空列表、替换结果时 `URL.revokeObjectURL`，页面卸载时全部释放（spec `client-side-privacy`）。

### D5: 核心模块划分（框架无关，可单测）

```
src/
  core/
    types.ts          # ImageFormat / OutputFormat / CompressionSettings / CompressionResult / 错误类型
    format.ts         # 魔数识别（JPEG/PNG/WebP）、格式 <-> MIME <-> 扩展名映射
    validate.ts       # 文件校验：格式 + 50MB 上限 -> 接受 / 拒绝(原因)
    sizing.ts         # 计算目标尺寸（最大宽高约束、不放大）、节省字节与百分比
    naming.ts         # 下载文件名（{原名}-compressed.{ext}）与 zip 内重名去重
    zip.ts            # fflate 打包（异步 zip，避免阻塞主线程）
    engine.ts         # 单张图片处理管线：decode -> resize -> encode（在 worker 中调用）
    worker/
      compressor.worker.ts  # worker 入口，消息协议
      pool.ts               # worker 池、队列、任务分发、generation 过滤
  stores/
    compressor.ts
  components/
    PrivacyNotice.vue   # 隐私声明
    DropZone.vue        # 点击 / 拖拽 / 粘贴输入与错误提示
    SettingsPanel.vue   # 输出格式、质量、最大宽高
    TaskList.vue / TaskItem.vue  # 状态、大小统计、单张下载、重试、移除
    CompareViewer.vue   # 并排 / 滑块对比
    StatsBar.vue        # 整体进度与“打包下载全部”
  views/
    HomeView.vue        # 工作区组装
```

- 格式识别基于魔数（JPEG `FF D8 FF`、PNG `89 50 4E 47`、WebP `52 49 46 46 .. 57 45 42 50`），不信任文件名后缀（spec `image-ingestion`）。
- 校验在 `addFiles` 时同步读取文件头即可完成；文件大小检查不需要读取内容。
- 文件大小格式化（B/KB/MB）与百分比计算在展示层工具函数中，保留 `-0%` 之外的负值表示增大。
- 移除模板示例文件：`views/AboutView.vue`、`components/HelloWorld.vue`、`TheWelcome.vue`、`WelcomeItem.vue`、`icons/*`、`assets/base.css`、`assets/logo.svg`、`stores/counter.ts`。保留 vue-router，仅保留 `/` 一条路由。

### D6: 对比视图实现

- 并排模式：两个等宽容器并排，`<img>` 使用 `object-fit: contain`，保证不同尺寸的原图/结果等比显示不拉伸。
- 滑块模式：同一显示框内下层放原图、上层放压缩图并用 `clip-path: inset(0 0 0 X%)`（或 width）按滑块值裁剪，滑块用 `<input type="range">`，支持键盘操作。
- 图片元素 `src` 使用 store 中的 object URL；原图展示的是输入文件的 object URL（浏览器渲染时已按方向信息显示）。

### D7: 下载与 zip

- 单张下载：`naming.ts` 生成 `{basename}-compressed.{jpg|png|webp}`，以 `URL.createObjectURL(blob)` + `<a download>` 触发，随后释放该临时 URL。
- 批量下载：取所有 `status === 'done'` 的任务结果，用 `naming.ts` 的 `dedupeNames` 生成 zip 内唯一文件名（重名追加 `-1`、`-2`…），`fflate` 的异步 `zip()` 在浏览器内生成 `Uint8Array`，Blob 类型 `application/zip`，文件名 `compressed-images.zip`。
- 无已完成任务时打包按钮禁用；任务处理中/失败不提供下载按钮。

### D8: 测试策略

- **Vitest**（`environment: 'node'`，纯函数无需 DOM）：`format.ts`（魔数识别）、`validate.ts`（格式/大小边界，50MB 恰好通过、超出拒绝）、`sizing.ts`（宽度/高度约束、不放大、四舍五入）、`naming.ts`（多扩展名、输出格式扩展名、去重）、节省比例计算（含负数）。
- **Playwright**（`@playwright/test`，chromium 为主，可加 webkit 冒烟）：真实浏览器中走通“输入图片 → 默认压缩 → 下载单张 → 打包下载 zip → 修改设置后结果更新 → 移除/清空”主流程；断言下载文件大小与 zip 条目名。使用仓库内固定的测试图片 fixtures。
- 测试脚本加入 `package.json`：`test`（vitest run）、`test:e2e`（playwright test）。
- 手工/自动化校验隐私声明：E2E 中监听 `page.on('request')`，断言处理期间没有请求携带图片数据。

### D9: 样式与部署

- Tailwind CSS v4：`pnpm add tailwindcss @tailwindcss/vite`，`vite.config.ts` 注册插件，`src/assets/main.css` 改为 `@import 'tailwindcss';` 并定义少量 `@theme` 变量；移除模板 CSS。
- `vercel.json`：
  - `framework: "vite"`，`buildCommand: "pnpm build"`，`outputDirectory: "dist"`。
  - `rewrites`：`{"source": "/((?!assets/).*)", "destination": "/index.html"}`，保证非静态资源路径回退到 SPA（静态文件优先命中）。
  - `headers`：`/assets/(.*)` 设置 `Cache-Control: public, max-age=31536000, immutable`。
- 无任何 `api/` 目录或 Serverless Function。
- 部署走 Vercel Git 集成或 `vercel` CLI；PR/preview 部署用于 E2E 验证。

## Risks / Trade-offs

- [大图内存占用高（如 8000x8000 RGBA 约 256MB）] → 单文件上限 50MB 且解码后记录尺寸；Worker 池上限 4 且每 Worker 一次一张；处理完立即 `bitmap.close()` 并释放中间缓冲区；解码失败按任务失败处理并提示。
- [Safari 旧版本缺少 OffscreenCanvas / createImageBitmap 选项] → 入口特性检测，不支持时显示明确提示；MVP 目标为最近两个大版本的主流浏览器。
- [WASM 编码器首次加载耗时] → 按格式动态加载 + Vercel 长缓存；处理中任务显示进度/进行中状态。
- [PNG + oxipng 对大图较慢] → oxipng 使用 level 2 折中；如果实测过慢可改为仅 encode、不 optimize（不影响 spec）。
- [设置频繁变化导致重复计算] → 300ms 防抖 + `generation` 丢弃过期结果。
- [输出可能大于原图（尤其不压缩/PNG 转 JPEG 低质量等场景）] → 如实展示负节省/增大百分比，不阻止下载。
- [纯前端无法处理浏览器不能解码的格式（HEIC、TIFF 等）] → MVP 明确不支持并在输入时提示；后续可加 WASM 解码器扩展。
- [对比视图的原图 object URL 与结果格式不同导致浏览器兼容问题（如 WebP）] → 目标浏览器均原生支持 WebP 显示。

## Migration Plan

- 绿地项目，无旧数据迁移。实现顺序：依赖与 Vite/Tailwind 配置 → core 纯函数与单测 → Worker 管线与池 → store → UI 组件 → 下载/打包 → Vercel 配置与 E2E。
- 回滚：每次部署为 Vercel 不可变部署，可一键回滚到之前的部署；开发分支可整体回退该变更。
- 发布前验证：`pnpm lint`、`pnpm type-check`、`pnpm test`、`pnpm build`、`pnpm test:e2e`，以及 `vercel` 预览部署上手动走通主流程。
