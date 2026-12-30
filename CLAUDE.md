# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

Package manager: `pnpm` (lockfile is `pnpm-lock.yaml`). Requires Node `^22.18.0 || >=24.12.0`.

- `pnpm dev` — start Vite dev server (includes Vue DevTools plugin)
- `pnpm build` — type-check (`vue-tsc --build`) and build in parallel
- `pnpm build-only` — build without type-checking
- `pnpm type-check` — run `vue-tsc --build` only
- `pnpm preview` — preview the production build locally
- `pnpm lint` — run oxlint then ESLint, both with `--fix` (runs via `run-s`, so lint:oxlint then lint:eslint)
- `pnpm lint:oxlint` / `pnpm lint:eslint` — run one linter only
- `pnpm format` — run `oxfmt src/` (formatting is only applied to `src/`)
- `pnpm test` — run Vitest once (`vitest run`) over `tests/unit/**/*.spec.ts` and `src/**/*.spec.ts`
- `pnpm test:e2e` — run Playwright against the Vite dev server (`webServer` on port 5173); pass flags without `--`, e.g. `pnpm test:e2e --list` or `pnpm test:e2e smoke.spec.ts`

Vitest runs in the `node` environment by default; component tests opt into DOM via a `// @vitest-environment happy-dom` docblock. `vitest.config.ts` re-declares the `@` alias for `./src`. Playwright lives in `playwright.config.ts` (chromium project, tests in `tests/e2e/`); install its browser with `pnpm exec playwright install chromium`.

## Architecture

Vue 3 + Vite + TypeScript SPA scaffolded from the create-vue template, intended to become a browser-only online image compression tool deployed as static assets on Vercel. The app is still largely the stock template (Home/About demo pages, counter store) while the `mvp-image-compressor` OpenSpec change is being implemented. Planned modules, specs and design live under `openspec/changes/mvp-image-compressor/`.

- `src/main.ts` — entry point: creates the app, registers Pinia and the router, mounts to `#app`.
- `src/App.vue` — root component with the header/nav layout and `<RouterView />`.
- `src/router/index.ts` — routes use `createWebHistory` with `import.meta.env.BASE_URL`. `HomeView` is eagerly imported; `AboutView` is lazy-loaded for route-level code splitting.
- `src/stores/counter.ts` — Pinia setup-style store (`defineStore('counter', () => { ... })`).
- `src/views/` — page components; `src/components/` — reusable components; `src/assets/` — global CSS (`main.css` is the Tailwind entry) and static assets imported by components. Files in `public/` are served at the root without processing.
- `src/core/` (being added) — framework-agnostic image processing code: format detection, validation, sizing, naming, zip and the Web Worker/`@jsquash` codec pipeline.

`@` is aliased to `./src` (in `vite.config.ts`, `tsconfig.app.json`, `vitest.config.ts`); `@/` imports work in components, `../` relative imports are used in router/views as well — either is accepted.

TypeScript is split into project references: `tsconfig.app.json` (DOM code in `src/`, `noUncheckedIndexedAccess: true`, excludes `src/**/__tests__/*`) and `tsconfig.node.json` (Vite/Vitest/Playwright/ESLint config files). `vue-tsc --build` checks both and stores `.tsbuildinfo` files under `node_modules/.tmp/`.

## Tooling conventions

- Styling: Tailwind CSS v4 via the `@tailwindcss/vite` plugin (CSS-first config — no `tailwind.config.js`). `src/assets/main.css` contains `@import 'tailwindcss';`.
- Image codecs: `@jsquash/jpeg`, `@jsquash/png`, `@jsquash/webp`, `@jsquash/oxipng` ship their own `.wasm` files next to the JS. `vite.config.ts` sets `assetsInclude: ['**/*.wasm']` and excludes those packages from `optimizeDeps` so the WASM URLs resolve. Bulk download zipping uses `fflate`.
- Formatting: `oxfmt` with `semi: false`, `singleQuote: true` (`.oxfmtrc.json`); `.editorconfig` sets 2-space indent, LF, max line 100. VS Code uses oxc as default formatter with format-on-save.
- Linting is layered: oxlint (`.oxlintrc.json`, plugins eslint/typescript/unicorn/oxc/vue, `correctness` as error) then ESLint (flat config in `eslint.config.ts`: Vue essential + `vueTsConfigs.recommended`, with `eslint-plugin-oxlint` disabling rules already covered by oxlint and `eslint-config-prettier` skipping formatting rules).
- Lint/format commands apply fixes in place; the build command does not run lint.

## Deployment (Vercel)

Static-only deployment — no Serverless Functions and no `api/` directory; image data must never be uploaded. `vercel.json` sets the Vite framework preset, `pnpm build` → `dist`, an SPA rewrite (`/((?!assets/).*)` → `/index.html`) and immutable cache headers for `/assets/*` (hashed JS/CSS/WASM). Deploy via Vercel Git integration or the `vercel` CLI.
