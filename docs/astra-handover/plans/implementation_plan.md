# Repository Hardening & Improvement Plan (`entebbe-botanical-3d`)

This plan turns the five findings from the repository analysis into a safe, phased execution roadmap with full verification and GitHub sync.

> [!IMPORTANT]
> **Decisions needed before execution:**
> 1. **Branch Sync (`main` vs `codex/canopy-adventure`):** `codex/canopy-adventure` is currently 9 commits ahead of `main`. Should we merge `codex/canopy-adventure` into `main` after completing this plan, or keep all work on `codex/canopy-adventure`?
> 2. **Production Persistence (Supabase):** Do you want to wire up a Supabase backend for `/api/leaderboard` and `/api/pins` (for Vercel production), or keep Phase 2 deferred until you provision a Supabase project?
> 3. **Scope of Refactoring:** Should we include Phase 3 (splitting `useGardenStore.ts` into Zustand slices) now, or focus strictly on Phase 1 (lint/config/test hygiene) + Phase 2?

---

## Phase 1: Lint, Build Config & Test Hygiene

### 1.1 Configure ESLint & Replace Deprecated `next lint`
- **Add** [eslint.config.mjs](../../../eslint.config.mjs) using ESLint v9 flat config with `eslint-config-next` (`@eslint/eslintrc` `FlatCompat` or native flat config supported by `eslint-config-next@15.3.1`), ignoring `.next/`, `node_modules/`, `.data/`, and `scripts/*.py`.
- **Modify** [package.json](../../../package.json): update `"lint": "next lint"` to `"lint": "eslint ."` so CI and local runs work non-interactively without Next.js 16 deprecation warnings.
- **Fix** any genuine lint errors surfaced across `src/` and `tests/` (keeping Three.js/R3F patterns clean without disabling important safety rules).

### 1.2 Silence Next.js Workspace Root Lockfile Warning
- **Modify** [next.config.ts](../../../next.config.ts): set `outputFileTracingRoot: path.join(__dirname)` so Next.js does not confuse `C:\Users\y\package-lock.json` with this workspace's root.

### 1.3 Clean Up Test Stderr Noise
- **Modify** [tests/runnerPause.test.ts](../../../tests/runnerPause.test.ts): scope a `vi.spyOn(console, 'error')` (or render via a minimal R3F-safe stub) during `renderToString(ExplorerCharacter)` so the expected React DOM casing warnings for `<circleGeometry />` / `<meshBasicMaterial />` no longer pollute Vitest output while keeping all 5 pause assertions identical.

---

## Phase 2: Serverless Persistence Readiness *(Optional — Pending Confirmation)*

Currently on Vercel:
- `/api/leaderboard` intentionally returns `503` (file storage disabled on serverless).
- `/api/pins` and `/api/presence` use in-memory stores that do not share state across serverless instances.

If approved:
- **Add** `src/lib/leaderboard/supabaseStorage.ts`: implements the same `list()` / `add()` interface as `FileLeaderboardStore` backed by a `leaderboard_entries` table in Supabase, selected automatically when `LEADERBOARD_STORAGE=supabase` (or on Vercel when Supabase credentials are present). Keep `FileLeaderboardStore` as the default for local dev and VM deployments so all 23 existing tests in [tests/leaderboard.test.ts](../../../tests/leaderboard.test.ts) continue passing untouched.
- **Update** [src/app/api/pins/route.ts](../../../src/app/api/pins/route.ts): optionally persist/query non-expired community pins via Supabase when configured, falling back gracefully to the existing in-memory store.
- **Add** `.env.example` documenting `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `LEADERBOARD_STORAGE`, and `LEADERBOARD_DATA_DIR`, plus a `supabase/schema.sql` migration file.

---

## Phase 3: Modularize `useGardenStore.ts` *(Optional — Pending Confirmation)*

[src/lib/store/useGardenStore.ts](../../../src/lib/store/useGardenStore.ts) is 1,253 lines (~43 KB) combining 5 distinct domains.
- **Refactor** into typed Zustand slices under `src/lib/store/slices/`:
  - `sceneAndWeatherSlice.ts` (quality, POV, wardrobe/GLB, time of day, weather, hydrology)
  - `navigationAndGpsSlice.ts` (tour/free-roam state, A* routing, live/simulated GPS, custom waypoints)
  - `runnerSlice.ts` (runner state, lanes, jumps/slides, score, power-ups, missions, chasers)
  - `multiplayerSlice.ts` (room code, remote players, chat, race invites)
  - `worldInteractionSlice.ts` (community pins, benches/interactables, specimen drawer)
- **Preserve** the exact public `useGardenStore` hook, state shape, and exported types in `useGardenStore.ts` so zero call sites break.

---

## Phase 4: Verification, Debug Check & Mandatory GitHub Push/Sync

### 4.1 Comprehensive Verification & Debug Check
Run the full validation suite after all edits and fix any issues found:
1. `npm run typecheck` (`tsc --noEmit`) — must exit 0.
2. `npm run lint` (`eslint .`) — must exit 0 with no errors.
3. `npm run test` (`vitest run`) — all 31+ test files / 227+ tests must pass cleanly.
4. `npm run build` (`next build`) — full production build must succeed without workspace-root warnings or type/bundling errors.

### 4.2 Mandatory GitHub Commit, Push & Branch Sync
1. Review `git status` and `git diff --stat` to ensure no unintended files, secrets (`.env.local`), or temporary data (`.data/`) are staged.
2. Commit all changes with a clear conventional commit message on `codex/canopy-adventure` and push to `origin/codex/canopy-adventure`.
3. *(If approved in the decision above)* Fast-forward / merge `codex/canopy-adventure` into `main` and push `origin/main` so production and `main` are fully synchronized.
