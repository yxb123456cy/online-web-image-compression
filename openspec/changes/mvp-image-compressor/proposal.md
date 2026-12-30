# Proposal

## Why

当前仓库只有 create-vue 模板，尚无产品功能。需要一个可在 Vercel 上静态部署的在线图片压缩 Web 工具：用户选择图片、调整压缩参数、预览效果并下载结果，全程在浏览器本地完成、不上传图片，以解决“不想把照片交给第三方服务器”的隐私顾虑，同时避免服务端请求体大小限制与算力成本。

## What Changes

- 新增纯浏览器端的图片压缩能力：基于 Web Worker 与 WASM 编码器（@jsquash 系列）处理 JPEG / PNG / WebP，支持输出格式选择（保持原格式 / JPEG / PNG / WebP）、质量调节、最大宽高尺寸限制、EXIF 方向校正与元数据剥离。
- 新增图片输入能力：点击选择、拖拽、粘贴（Ctrl+V）多文件，校验格式与文件大小上限。
- 新增批量任务处理：任务队列、受控并发、进度展示、失败重试与移除。
- 新增结果预览与对比：压缩前后文件大小、节省比例、输出尺寸，以及原图/压缩图对比视图。
- 新增下载导出：单张下载（`{原名}-compressed.{ext}`）与全部结果打包 zip 下载（纯前端打包）。
- 新增本地处理与隐私声明：所有图片处理在浏览器内完成，不向服务器上传图片数据，界面明示。
- 引入 Tailwind CSS v4 作为样式方案，替换模板默认页面与样式为压缩工具界面。
- 新增 Vercel 静态部署配置（Vite 预设、SPA fallback、静态资源缓存）与测试基础设施（Vitest、Playwright）。
- 不包含（留待后续）：AVIF 输出、HEIC 输入、目标大小压缩、压缩预设、PWA 离线、i18n、服务端处理路径。

## Capabilities

### New Capabilities

- `image-ingestion`: 文件的点击选择、拖拽与粘贴输入，支持格式与文件大小/数量校验，以及非法输入的提示。
- `image-compression`: 浏览器本地压缩处理的核心行为——输出格式、质量、尺寸限制、EXIF 方向与元数据剥离、处理结果（Blob/尺寸/格式）与错误处理。
- `batch-processing`: 多文件任务的队列、并发控制、状态流转、进度展示、失败重试与移除。
- `result-preview`: 压缩前后大小与节省比例展示、原图/压缩图对比视图、任务切换。
- `download-export`: 单张下载命名规则与全部结果 zip 打包下载。
- `client-side-privacy`: 本地处理保证（不上传图片数据）与界面隐私声明。

### Modified Capabilities

（无）

## Impact

- 依赖新增：`tailwindcss`、`@tailwindcss/vite`、`@jsquash/jpeg`、`@jsquash/png`、`@jsquash/webp`、`@jsquash/oxipng`、`@jsquash/resize`、`@jsquash/rotate`、`fflate`；开发依赖新增 `vitest`、`@vue/test-utils`、`happy-dom`、`@playwright/test`。
- 构建配置：`vite.config.ts` 增加 Tailwind 插件、WASM 资源与 `optimizeDeps` 配置；新增 `vercel.json`（SPA fallback、缓存头）。
- 代码结构：在 `src/` 下新增压缩引擎（Worker 与编解码调用）、文件输入、任务队列 store、结果列表/对比/设置面板等组件，替换模板示例页面（`HomeView`、`AboutView`、`HelloWorld` 等）。
- 部署：Vercel 静态托管，无 Serverless Functions；不上传图片数据。
