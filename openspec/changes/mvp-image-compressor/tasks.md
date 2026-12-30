# Tasks

## 1. 工程与构建配置

- [x] 1.1 添加运行时依赖（`tailwindcss`、`@tailwindcss/vite`、`@jsquash/jpeg`、`@jsquash/png`、`@jsquash/webp`、`@jsquash/oxipng`、`fflate`）与开发依赖（`vitest`、`@vue/test-utils`、`happy-dom`、`@playwright/test`），验证 `pnpm install` 成功且 `package.json`、`pnpm-lock.yaml` 已更新
- [x] 1.2 配置 Tailwind CSS v4 与 Vite：`vite.config.ts` 注册 `@tailwindcss/vite`、添加 `assetsInclude: ['**/*.wasm']` 与 `@jsquash/*` 的 `optimizeDeps.exclude`；`src/assets/main.css` 改为 `@import 'tailwindcss';`；验证 `pnpm build` 通过且一个 Tailwind 工具类在页面中生效
- [x] 1.3 添加 Vitest 与 Playwright 配置（`vitest.config.ts`、`playwright.config.ts`，Playwright `webServer` 启动应用）及 `package.json` 脚本 `test`、`test:e2e`；验证 `pnpm test` 可运行（含一个示例纯函数测试）、`pnpm test:e2e -- --list` 能列出用例
- [x] 1.4 添加 `vercel.json`（framework `vite`、`buildCommand: pnpm build`、`outputDirectory: dist`、非静态资源路径回退 `/index.html` 的 rewrite、`/assets/*` 的 immutable 缓存头）；验证 JSON 合法、`pnpm build` 产出 `dist/` 且资源带哈希、仓库内无 `api/` 目录
- [x] 1.5 在 `CLAUDE.md` 中补充新增的命令（`test`、`test:e2e`）、Tailwind、测试目录与 Vercel 部署说明；验证文档中列出的命令与实际 `package.json` 脚本一致

## 2. 核心纯函数与单元测试

- [x] 2.1 实现 `src/core/types.ts` 与 `src/core/format.ts`（JPEG/PNG/WebP 魔数识别、格式与 MIME/扩展名映射）并编写 `format.spec.ts`；验证 `pnpm test` 通过，覆盖合法魔数、后缀与实际内容不符的文件
- [x] 2.2 实现 `src/core/validate.ts`（格式校验 + 50MB 上限，返回接受列表与带原因的拒绝列表）并编写 `validate.spec.ts`；验证测试覆盖恰好 50MB 接受、超出 50MB 拒绝、不支持格式拒绝、混合输入
- [x] 2.3 实现 `src/core/sizing.ts`（按最大宽高等比计算目标尺寸、不放大、最小 1px；节省字节数与百分比计算）并编写 `sizing.spec.ts`；验证测试覆盖仅限宽、仅限高、宽高同时限制、不放大、不限制、负节省
- [x] 2.4 实现 `src/core/naming.ts`（`{原名去扩展名}-compressed.{jpg|png|webp}` 命名、zip 内重名去重追加 `-1`/`-2`）并编写 `naming.spec.ts`；验证测试覆盖多扩展名文件名、三种输出扩展名映射、重名去重

## 3. 浏览器处理管线与 Worker 池

- [x] 3.1 实现 `src/core/engine.ts`：`createImageBitmap(..., { imageOrientation: 'from-image' })` 解码 → 按 `sizing` 结果在 OffscreenCanvas 上高质量缩放 → `getImageData` → 按格式动态 `import` 对应 `@jsquash/*/encode`（PNG 额外经 `@jsquash/oxipng` level 2）→ 输出 Blob、尺寸与格式，并在结束后释放 ImageBitmap；验证 `pnpm type-check` 通过，且在 `pnpm dev` 浏览器控制台对 JPEG/PNG/WebP 各处理一次，输出格式、尺寸、体积符合预期
- [x] 3.2 实现 `src/core/worker/compressor.worker.ts`：带 `taskId`、`generation`、设置与文件数据的请求/响应消息协议，调用 `engine.ts` 并返回结果或可读错误信息；验证 `pnpm type-check` 通过，且错误输入（损坏文件）返回失败消息而非未捕获异常
- [x] 3.3 实现 `src/core/worker/pool.ts`：可注入 Worker 工厂的池（并发 = `clamp(hardwareConcurrency || 1, 1, 4)`）、等待队列、过期 `generation` 结果丢弃、已移除任务的陈旧结果丢弃，并编写 `pool.spec.ts`（使用假 Worker）验证并发不超过池大小、排队顺序、过期与已移除结果被丢弃、任务异常时池继续可用
- [x] 3.4 实现浏览器能力检测函数（`createImageBitmap`、`OffscreenCanvas`）及不支持时的界面提示；验证单元测试覆盖支持/不支持两种能力输入，`pnpm test` 通过

## 4. 状态管理与界面

- [x] 4.1 实现 `src/stores/compressor.ts`：`settings`（默认 `original` / 质量 80 / 无尺寸限制）、`tasks`、`selectedTaskId`、整体进度派生值，动作 `addFiles`（接入 `validate` 并返回拒绝列表）、`removeTask`、`retryTask`、`clearAll`、设置变更后 300ms 防抖的 `reprocessAll`（新 `generation` 重排所有任务），以及原图/结果 object URL 的创建与 `revokeObjectURL` 释放；编写 store 单元测试（模拟 Worker 池）验证接受/拒绝、移除后数据释放、重试、清空、设置变更触发重处理
- [x] 4.2 实现 `PrivacyNotice.vue`（首页首屏可见的“本地处理、不上传服务器”声明）与 `DropZone.vue`（点击选择、拖拽、粘贴 Ctrl+V 输入多文件，展示非法文件的拒绝原因）；编写组件测试验证粘贴/选择/拖拽触发 `addFiles`、拒绝原因被渲染
- [x] 4.3 实现 `SettingsPanel.vue`（输出格式四选一、质量 1–100 滑块、最大宽/高输入，留空表示不限制并校验正整数）；编写组件测试验证默认值与修改后 store 同步、非法尺寸输入被拒绝
- [x] 4.4 实现 `TaskList.vue`、`TaskItem.vue`、`StatsBar.vue`：任务状态展示（等待中/处理中/已完成/失败）、结果摘要（原大小、输出大小、节省百分比、输出尺寸与格式、增大时显示负节省）、整体进度、单张下载与重试/移除/清空操作及其可用性（未完成任务不可下载、无完成任务时打包禁用）；编写组件测试覆盖状态与摘要渲染、操作可用性
- [x] 4.5 实现 `CompareViewer.vue`：默认选中第一个完成任务、点击列表切换预览对象、并排对比与滑块对比两种模式（滑块用 `clip-path` 裁剪，图片 `object-fit: contain` 保证不变形）；编写组件测试覆盖模式切换、选中切换、滑块值改变时裁剪样式变化
- [x] 4.6 移除模板示例文件（`AboutView.vue`、`HelloWorld.vue`、`TheWelcome.vue`、`WelcomeItem.vue`、`icons/*`、`assets/base.css`、`assets/logo.svg`、`stores/counter.ts`），在 `HomeView.vue` 组装工作区并保留 `/` 单一路由；验证 `pnpm lint`、`pnpm type-check` 通过，`pnpm dev` 中可完成一次上传→压缩→对比的完整流程

## 5. 下载与打包

- [x] 5.1 实现 `src/core/zip.ts`：用 `fflate` 异步 `zip` 生成 `compressed-images.zip` 的数据（文件名来自 `naming.dedupeNames`），并编写 `zip.spec.ts` 用 `unzipSync` 断言条目名称、内容与重名去重；验证 `pnpm test` 通过
- [x] 5.2 将单张下载（`{原名}-compressed.{ext}`，临时 object URL 用完即释放）与打包下载全部（仅包含已完成任务、本地生成 zip）接入 `TaskItem.vue` / `StatsBar.vue`；编写单元测试（mock 下载触发）验证文件名、未完成任务被排除、无可下载结果时操作禁用；验证 `pnpm test` 通过

## 6. E2E 集成验证与文档

- [ ] 6.1 在 `tests/fixtures/` 添加测试图片（小尺寸 JPEG、PNG、WebP，以及一张带 EXIF Orientation 6 与 GPS 信息的 JPEG）；验证 fixtures 可被测试读取且格式符合描述
- [ ] 6.2 编写 Playwright E2E 主流程测试：多文件输入（点击与粘贴）→ 默认压缩 → 摘要与默认选中 → 修改质量/格式/尺寸后结果更新 → 移除任务、清空列表 → 不支持格式与超限文件提示；验证 `pnpm test:e2e` 通过
- [ ] 6.3 编写 Playwright 下载测试：单张下载文件名与字节大小正确；打包下载 `compressed-images.zip` 仅包含已完成任务、重名文件去重；未完成任务不包含；验证 `pnpm test:e2e` 通过
- [ ] 6.4 编写 Playwright 方向与元数据测试：EXIF Orientation 6 图片输出画面方向正确（像素尺寸互换且抽样像素符合旋转结果），输出文件不含 EXIF/GPS；验证 `pnpm test:e2e` 通过
- [ ] 6.5 编写隐私 E2E 测试：监听页面所有网络请求，处理与下载期间无请求发往服务端或携带图片数据，仅加载静态资源；验证 `pnpm test:e2e` 通过
- [ ] 6.6 更新 `README.md` 为项目实际说明（功能、本地开发命令、测试命令、Vercel 部署方式、隐私说明）；验证文档中的命令在干净环境可执行，且执行 `pnpm lint`、`pnpm type-check`、`pnpm test`、`pnpm build`、`pnpm test:e2e` 全部通过

## Workflow follow-up

- 将变更部署到 Vercel 预览环境并手动走通主流程（输入、压缩、对比、单张下载、打包下载）。
- 满足评审要求后将本变更归档（archive），使 specs 合并入 `openspec/specs/`。
