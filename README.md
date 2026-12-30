# online-web-image-compression

一个纯浏览器端的在线图片压缩工具：支持 JPEG / PNG / WebP 输入，多文件批量压缩，可调节输出格式、质量与最大尺寸，并实时对比压缩前后的效果。**所有图片处理都在浏览器本地完成，不会上传到任何服务器。**

在线地址（Vercel）：<https://online-web-image-compression.vercel.app>

## 功能

- **多种输入方式**：点击选择、拖拽、粘贴（Ctrl+V），支持一次添加多张图片；按文件内容的魔数识别格式（不信任文件名后缀）；单个文件上限 50MB。
- **压缩设置**：输出格式（保持原格式 / JPEG / PNG / WebP）、质量 1–100（默认 80，仅对 JPEG / WebP 生效）、可选最大宽度 / 最大高度（等比缩小、不放大）。
- **图像处理**：按 EXIF 方向自动旋正，默认剥离 EXIF / GPS 等全部元数据；PNG 输出额外经过 oxipng 无损优化。
- **批量处理**：任务队列与受控并发（`min(CPU 逻辑核心数, 4)`），展示等待中 / 处理中 / 已完成 / 失败状态、整体进度，可重试失败任务、移除单张或清空全部。
- **结果对比**：原图与压缩结果的大小、节省百分比、尺寸与格式；并排对比与滑块对比两种模式。
- **下载**：单张下载命名为 `{原名}-compressed.{jpg|png|webp}`；"打包下载全部" 在浏览器内生成 `compressed-images.zip`（重名自动追加 `-1`、`-2`），仅包含已完成的任务。
- **自动重处理**：修改压缩设置后，已有任务会按新设置重新处理（300ms 防抖）。

## 技术栈

- Vue 3 + Vite + TypeScript（SPA，`vue-router` 单路由）
- Pinia 状态管理
- Tailwind CSS v4（`@tailwindcss/vite`）
- 编解码：`@jsquash/jpeg`、`@jsquash/png`、`@jsquash/webp`、`@jsquash/oxipng`（WASM，按输出格式按需加载，运行在 Web Worker 池中）
- 打包：`fflate`（浏览器内生成 zip）
- 测试：Vitest（单元/组件测试）+ Playwright（真实浏览器 E2E）
- 代码检查与格式化：oxlint、ESLint、oxfmt

## 本地开发

环境要求：Node `^22.18.0 || >=24.12.0`，包管理器使用 `pnpm`。

```sh
pnpm install       # 安装依赖
pnpm dev           # 启动开发服务器（默认 http://localhost:5173）
pnpm build         # 类型检查 + 生产构建（输出到 dist/）
pnpm build-only    # 仅生产构建，不做类型检查
pnpm preview       # 本地预览生产构建
pnpm type-check    # vue-tsc 类型检查
pnpm lint          # oxlint + ESLint（自动修复）
pnpm format        # oxfmt 格式化 src/
```

## 测试

```sh
pnpm test          # 运行 Vitest 单元/组件测试（tests/unit 与 src/**/*.spec.ts）
pnpm test:e2e      # 运行 Playwright E2E 测试（自动启动 Vite 开发服务器）
pnpm test:e2e --list   # 仅列出 E2E 用例
```

首次运行 E2E 前需要安装 Playwright 的 Chromium 浏览器：

```sh
pnpm exec playwright install chromium
```

## 部署（Vercel）

项目仅包含静态资源，没有 Serverless Functions 或 `api/` 目录。`vercel.json` 已配置：

- 框架预设 `vite`，构建命令 `pnpm build`，输出目录 `dist`
- 非 `/assets/` 路径回退到 `/index.html`（SPA 路由）
- `/assets/*` 带内容哈希的 JS/CSS/WASM 资源使用 `Cache-Control: public, max-age=31536000, immutable`

部署方式任选其一：

1. **Git 自动部署**：在 Vercel 导入 GitHub 仓库并连接后，推送到 `main` 即自动触发生产部署，其他分支 / PR 生成预览部署。
2. **Vercel CLI**：

```sh
vercel link --yes --project online-web-image-compression   # 关联项目（首次）
vercel --prod                                              # 部署到生产环境
```

注意：项目默认开启了 Deployment Protection，公开访问前请在 Vercel 项目 Settings → Deployment Protection 中按需关闭。

## 隐私说明

- 图片的解码、缩放、旋转、编码与 zip 打包全部在用户浏览器内完成，应用不会把图片内容或任何派生数据发送到服务器。
- 网络请求只用于加载应用的静态资源（脚本、样式、WASM 编解码器）。
- 图片数据仅在当前页面会话的内存中持有；移除任务、清空列表或离开页面时会释放对应的 object URL 与数据，刷新页面后不保留任何内容。

## 浏览器支持

需要 `createImageBitmap` 与 `OffscreenCanvas`（Chrome / Edge 69+、Firefox 105+、Safari 16.4+）。浏览器不支持时首页会显示升级提示。

## 目录结构

```
src/
  core/        框架无关的图片处理核心（格式识别、校验、尺寸计算、命名、引擎、zip、下载、展示格式化、能力检测）
  core/worker/ 压缩 Worker、消息协议与调度池
  stores/      Pinia 状态管理（任务、设置、进度、URL 生命周期）
  components/  界面组件（DropZone、SettingsPanel、TaskList、TaskItem、StatsBar、CompareViewer、PrivacyNotice 等）
  views/       页面（HomeView 工作区）
tests/
  unit/        Vitest 补充单元测试
  e2e/         Playwright 端到端测试
openspec/      OpenSpec 规格与变更（当前实现见 openspec/changes/mvp-image-compressor/）
```
