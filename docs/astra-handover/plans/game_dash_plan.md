# Unified Game Dashboard & Progressive HUD Plan (`entebbe-botanical-3d`)

This plan implements the recommended **Hybrid Architecture (Live-World Command Dock + Progressive In-Game HUD)** to unify all five Entebbe Botanical Gardens experiences under one professional, clutter-free interface while keeping 80%+ of the 3D viewport unobstructed.

---

## Phase 1: Unified Cross-Route Command Dock (`GameDashDrawer`)

Create a single, cohesive hub accessible from every route (`/`, `/rally`, `/expedition/3d`, `/welcome`) so switching between modes feels like one AAA application.

### New Files
- **[src/components/hud/GameDashDrawer.tsx](../../../src/components/hud/GameDashDrawer.tsx)** — Glassmorphic slide-over Command Dock + compact top-level trigger pill (`Hub`):
  - **5 Macro Experience Cards** with live local metadata badges:
    1. **3D Park Tour & Live GPS** (`/`) — shows active garden zone & live Entebbe EAT weather status.
    2. **Trail Runner** (`/?mode=runner`) — shows saved personal high score & Ranger Rank.
    3. **Red Earth Rally** (`/rally`) — shows saved personal best Circuit/Stage time.
    4. **The White Flash 3D** (`/expedition/3d`) — shows fieldbook chapters discovered.
    5. **Illustrated Field Guide** (`/welcome`) — botanical & wildlife visual plates.
  - **Quick Controls Reference** section (context-aware: highlights Rally controls when on `/rally`, Tour/Runner controls when on `/`, Adventure controls on `/expedition/3d`).
  - **Active Mode Highlight** and `Escape` / backdrop-click dismissal.
  - **One-Click Switch:** Navigates cleanly via `next/link` (or switches Zustand `mode` directly when already on `/`).
- **[src/lib/hud/dashMetadata.ts](../../../src/lib/hud/dashMetadata.ts)** — Safe, SSR-friendly helper that reads saved local progress (`ebg_high_score`, `entebbe.rally.v7/v8.*`, `entebbe.white-flash.3d.v1`, fieldbook pages) with graceful fallback if `localStorage` is unavailable.

### Route Query Support
- **[src/app/page.tsx](../../../src/app/page.tsx)** — Support `?mode=runner` on mount so clicking **Trail Runner** from `/rally` or `/expedition/3d` lands straight into Runner mode.

---

## Phase 2: Red Earth Rally Progressive HUD & Garage Polish

Clean up the Rally garage and in-race dashboard in [src/app/rally/Rally.tsx](../../../src/app/rally/Rally.tsx) and [src/app/rally/rally.css](../../../src/app/rally/rally.css) using **zonal HUD discipline** and **progressive disclosure**:

### Garage Screen
- Replace the plain `← Gardens` link with the unified **Hub** button (keeping `exit` callback support when launched from `/expedition/3d`).
- Group garage configuration cleanly into **Mode (`Circuit race` / `Time trial`)**, **Conditions**, **Vehicle Selector** (with concise spec summary), and a **Collapsible Controls Guide** toggle so the garage feels sleek and uncluttered on both desktop and mobile.

### In-Race Dashboard (80/20 Viewport Discipline)
- **Top-Left:** Compact telemetry cluster (`LAP / POS` or `SECTOR`, stage timer, and penalty badge when active).
- **Top-Center:** Unobstructed co-driver callout + slim stage progress bar.
- **Top-Right Utility Bar:** Unified compact buttons: **Hub · Vehicle Controls (`⚙`) · Camera (`C`) · Audio · Pause (`P`)**.
- **Collapsible "Vehicle Controls" Drawer (Progressive Disclosure):**
  - Tucks secondary controls—**Wipers (`V`)**, **Headlights (`L`)**, **Recover +5s (`R`)**, and **VW Polo 9N3 Electrics (`I` Ignition, `Z`/`X` Indicators, `B` Hazards, `H` Horn)**—into a clean slide-down panel toggled from the top-right bar.
  - **State-Based Auto-Reveal:** When the Polo engine is off/stalled, or when rain starts with wipers off, show a subtle one-tap contextual action chip next to the callout (e.g., `Start engine (I)` / `Wipers off · Tap V`) without cluttering the screen during normal driving.
  - **All keyboard shortcuts remain active** whether the drawer is open or closed.
  - **Preserve existing `aria-label` hooks** and touch pedals (`Left`, `Right`, `Slide`, `Brake`, `Gas`, `Clutch`, `−/+` gears) so mobile play and existing tests remain 100% compatible.

---

## Phase 3: Main Garden Tour & Adventure Integration

- **[src/components/hud/TopBar.tsx](../../../src/components/hud/TopBar.tsx)** — Add the unified **Hub** pill at the left of the top bar so players in 3D Tour or Trail Runner can jump directly into **Red Earth Rally**, **The White Flash 3D**, or **Field Guide** in one click. Also remove the unused `weather` variable warning.
- **[src/app/expedition/3d/Adventure.tsx](../../../src/app/expedition/3d/Adventure.tsx)** — Mount `GameDashDrawer` trigger alongside the adventure HUD controls for consistent cross-mode navigation.

---

## Phase 4: Verification, Debug Check & Mandatory GitHub Push/Sync

### Automated Tests & Build Verification
- Add unit tests in `tests/dashMetadata.test.ts` verifying safe metadata parsing (empty storage, malformed JSON, Rally best times across v7/v8 keys, Runner high score).
- Run the full validation suite:
  1. `npm run typecheck` (`tsc --noEmit`) — 0 errors.
  2. `npm run lint` (`eslint .`) — 0 errors.
  3. `npm run test` (`vitest run`) — all existing 229+ tests plus new dashboard tests pass.
  4. `npm run build` (`next build`) — clean production build across all routes.

### Mandatory GitHub Commit & Push
- Review `git status` and `git diff --stat`.
- Commit all changes cleanly on `main` and push to `origin/main` (which triggers automatic Vercel production deployment).
