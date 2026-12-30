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

There is no test runner or test script configured in this project.

## Architecture

Vue 3 + Vite + TypeScript SPA scaffolded from the create-vue template. The app is currently the stock template (Home/About demo pages, counter store) and has not yet been developed into its intended purpose.

- `src/main.ts` — entry point: creates the app, registers Pinia and the router, mounts to `#app`.
- `src/App.vue` — root component with the header/nav layout and `<RouterView />`.
- `src/router/index.ts` — routes use `createWebHistory` with `import.meta.env.BASE_URL`. `HomeView` is eagerly imported; `AboutView` is lazy-loaded for route-level code splitting.
- `src/stores/counter.ts` — Pinia setup-style store (`defineStore('counter', () => { ... })`).
- `src/views/` — page components; `src/components/` — reusable components; `src/assets/` — global CSS (`main.css` imports `base.css`) and static assets imported by components. Files in `public/` are served at the root without processing.

`@` is aliased to `./src` (in `vite.config.ts` and `tsconfig.app.json`); `@/` imports work in components, `../` relative imports are used in router/views as well — either is accepted.

TypeScript is split into project references: `tsconfig.app.json` (DOM code in `src/`, `noUncheckedIndexedAccess: true`, excludes `src/**/__tests__/*`) and `tsconfig.node.json` (Vite/ESLint config files). `vue-tsc --build` checks both and stores `.tsbuildinfo` files under `node_modules/.tmp/`.

## Tooling conventions

- Formatting: `oxfmt` with `semi: false`, `singleQuote: true` (`.oxfmtrc.json`); `.editorconfig` sets 2-space indent, LF, max line 100. VS Code uses oxc as default formatter with format-on-save.
- Linting is layered: oxlint (`.oxlintrc.json`, plugins eslint/typescript/unicorn/oxc/vue, `correctness` as error) then ESLint (flat config in `eslint.config.ts`: Vue essential + `vueTsConfigs.recommended`, with `eslint-plugin-oxlint` disabling rules already covered by oxlint and `eslint-config-prettier` skipping formatting rules).
- Lint/format commands apply fixes in place; the build command does not run lint.
- No code generation, backend, or other services exist yet.
