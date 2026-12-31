# Plan B — Restructure as a Proper Game Shell

## Why the last pass fell short

The Hub drawer was **added on top of** the existing layout instead of reorganising it. The real problems are still there:

| Problem today | Where |
| --- | --- |
| Opening the site drops you straight into a heavy 3D scene with ~8 top-bar buttons (Tour, Runner, Story, GPS, Meet, Zones, POV, Scene) plus Hub | [TopBar.tsx](../../../src/components/hud/TopBar.tsx) |
| `/` mounts **every** HUD for Tour, Runner and Story at once (MiniMap, ZoneSelector, QuickNavBar, RunnerHUD, WeatherDispatch, Multiplayer, GPS, Specimen drawer…) | [page.tsx](../../../src/app/page.tsx) |
| Three different pause menus and three visual styles (emerald Tailwind, amber `rally.css`, `circuit.css`) | Tour, Rally, Adventure |
| Settings scattered: Scene popover, Adventure pause checkboxes, Rally resolution | 3 places, none persisted together |
| Confusing URLs: `/expedition`, `/expedition/3d`, `/welcome`, `/?mode=runner` | — |

This plan replaces that with the structure players expect from a finished game: **Title screen → Mode → Play → Pause → Back to menu.**

---

## Target structure

```mermaid
flowchart LR
  T["Title / Main Menu  /"] --> E["Explore  /explore"]
  T --> R["Trail Runner  /run"]
  T --> S["Story  /story"]
  T --> Y["Rally  /rally"]
  T --> P["Profile & Leaderboards  /profile"]
  T --> G["Field Guide  /guide"]
  T --> O["Settings (overlay)"]
  E & R & S & Y --> M["Shared Pause Menu (Esc)"]
  M -->|Quit to menu| T
```

| New route | Replaces | Contains |
| --- | --- | --- |
| `/` | 3D tour | Title screen + main menu (no heavy canvas) |
| `/explore` | `/` tour mode | Free-roam, guided routes, phone GPS, multiplayer meetups |
| `/run` | `/?mode=runner` | Trail Runner only |
| `/story` | `/expedition/3d` | The White Flash adventure |
| `/rally` | `/rally` | Red Earth Rally |
| `/profile` | — | Player name, stats, Supabase leaderboards |
| `/guide` | `/welcome` | Illustrated field guide |

Old URLs get permanent redirects in [next.config.ts](../../../next.config.ts) so existing links keep working. The 2D `/expedition` prototype is retired (redirect to `/story`).

---

## Phase 1 — Title screen & main menu (`/`)

- **Continue** button resumes the last mode played (saved locally).
- **Play** grid: Explore · Trail Runner · Story · Rally — each card shows one line of progress (best score, best time, chapters found).
- **Profile**, **Field Guide**, **Settings**, **Credits** as secondary items.
- Full keyboard (↑ ↓ Enter Esc), mouse and touch navigation.
- Lightweight background: satellite image of the gardens with a slow parallax / ambient audio — fast first paint, no 3D load until a mode is chosen.
- Delete the Hub drawer and the mode buttons in TopBar.

## Phase 2 — One shared Game Shell and Pause Menu

New `src/components/shell/`:
- `GameShell` — wraps every mode; owns Esc handling, focus trapping, audio-pause and "tab hidden → pause".
- `PauseMenu` — identical in all four modes: **Resume · Restart · Settings · Controls · Quit to menu**, plus a mode-specific slot (Rally: change car/course; Story: Field journal; Explore: Zones & Map).
- Remove the bespoke pause UIs in [Rally.tsx](../../../src/app/rally/Rally.tsx) and [Adventure.tsx](../../../src/app/expedition/3d/Adventure.tsx), keeping their game logic.

## Phase 3 — Mode-scoped, minimal HUDs

Each route mounts **only** its own HUD:

| Mode | Always visible | Moved into Pause Menu / tools |
| --- | --- | --- |
| Explore | Zone pill, mini-map, interaction prompt, pause | GPS, Meet, Zones & GIS, POV, Scene/weather, wardrobe |
| Runner | Score, distance, combo, pause | Missions, leaderboard |
| Story | Objective line, context action, pause | Journal, zones, assists |
| Rally | Timer/lap, callout, speed/gear, pedals, pause | Car electrics, wipers, lights, camera list |

Split [page.tsx](../../../src/app/page.tsx) into `/explore`, `/run` and `/story` pages that share `GardenCanvas` but not each other's HUDs or keyboard handlers.

## Phase 4 — Unified, persisted Settings

New `settingsSlice` (Zustand `persist` → localStorage), one Settings screen reachable from the menu and every pause menu:
- **Graphics:** quality preset, resolution scale, shadows.
- **Audio:** master / music / effects / engine volumes, mute.
- **Controls:** look sensitivity, invert Y, left-handed touch layout, key reference.
- **Accessibility:** reduced camera motion, HUD scale, captions for audio cues, high-contrast HUD.

Wire existing scattered toggles (TopBar Scene popover, Adventure checkboxes, Rally `graphicsProfile`) to this one store.

## Phase 5 — Profile & leaderboards (`/profile`)

- Player name (shared with multiplayer), totals across modes, personal bests.
- Leaderboard tabs: **Trail Runner** (existing Supabase table) and **Rally** (new `rally_times` table: course, car, conditions, time).
- Submit-score flows in Runner and Rally results screens point here.

## Phase 6 — One design system

- `src/components/ui/` — `Button`, `Panel`, `Tabs`, `Toggle`, `Slider`, `KeyHint`, `Card` built on shared design tokens (colour, type scale, spacing, radius) in `globals.css`.
- Garden palette (deep forest green + Entebbe red-earth amber accent) applied consistently to menu, HUDs, pause and settings; Rally and Story CSS migrated to the tokens.

## Phase 7 — Verification & mandatory GitHub sync

- Unit tests: route redirects, settings persistence/migration, pause-menu state, "Continue" resume logic, profile aggregation.
- Update Python browser tests whose URLs change (`/expedition/3d` → `/story`, etc.).
- Run `typecheck`, `lint`, `test`, `build`; browser walk-through on desktop and a mobile viewport (menu → each mode → pause → settings → quit to menu).
- Commit per phase and push to `origin/main` (Vercel auto-deploys); production smoke test on each route.

> [!IMPORTANT]
> **Decisions before I start:**
> 1. **What felt "not good enough"** about the Hub version — too many buttons, the look, the flow, or mobile? This sets priority.
> 2. **Scope:** build all 7 phases, or ship Phases 1–3 (menu, pause, clean HUDs) first and review?
> 3. **Menu background:** lightweight satellite/parallax image (fast), or a live low-detail 3D flyover (more impressive, slower to load)?
> 4. **Rally leaderboard:** add the online `rally_times` table, or keep Rally bests local only?
