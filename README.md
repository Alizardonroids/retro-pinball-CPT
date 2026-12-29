# Retro Pinball — Baseline Starter (`v1.0.0`)

A theme-agnostic 5-table retro arcade pinball starter codebase built with **Vite + TypeScript + Matter.js + HTML5 Canvas + Web Audio API**.

All gameplay systems, Matter.js physics, 3D no-slip rolling ball kinematics, Boss Arenas, Capture Mode, 5-tab Compendium, Upgrade Mode, per-table Item Shop economy, Daily Challenges, Career Achievements, Save/Resume slots, Haptics, PWA service worker, and procedural Lo-Fi soundtracks are intact using neutral placeholder identifiers (`table1`–`table5`, `SPECIMEN 1-01..`, `BOSS 01`–`BOSS 05`, `TIER 1`–`TIER 4`, `A-P-E-X` arc, `Item Shop`, `Compendium`, `Credits`).

## Commands

```bash
npm install
npm run generate-placeholders   # Regenerate all labeled placeholder PNGs + icon.svg
npm run dev                     # Start Vite dev server
npm run build                   # sync-changelog + tsc --noEmit + vite build
npm test                        # Run Vitest suites including CleanBaseline audit
```

## Architecture

- `src/config/` — Single source of truth for physics constants (`constants.ts`), 5 table palettes (`palette.ts`), and catalog metadata (`tables.ts`).
- `src/game/tables/Table1Engine.ts` .. `Table5Engine.ts` — Independent Matter.js pinball engines registered in `TableRegistry.ts`.
- `src/game/BossArenaEngine.ts` & `BossArenaConfig.ts` — Dedicated single-screen Boss Arenas for all 5 tables.
- `src/game/Table1CompendiumData.ts` .. `Table5CompendiumData.ts` — Per-table specimen rosters (`31, 23, 25, 30, 32` entries).
- `src/game/UpgradeSystem.ts` — 2-stage and 3-stage progression chains and weighted wild encounter logic.
- `src/game/ItemShopStore.ts` — Per-table isolated wallet (`Credits`), 8 permanent mods, and 9 run consumables.
- `src/render/` — Zero-`shadowBlur` Canvas renderers, shared true-3D `BallRenderer.ts`, geometric fallback `SpecimenSpriteRenderer.ts`, and PNG atlas/boss sheet slicers.
- `src/audio/` — Procedural Web Audio SFX and 5 table-specific Lo-Fi ambient soundtracks.
- `src/ui/` — Mobile-first modal UI layer (`CompendiumModal`, `ItemShopModal`, `UpgradePickerModal`, etc.).

## Drop-In Art Swap Guide

Replace any generated PNG in `src/assets/sprites/` with your own artwork matching the exact pixel dimensions and grid layout:

| File | Dimensions | Grid Layout | Cell Size |
| --- | --- | --- | --- |
| `table1-compendium-atlas.png` | `896x640` | `7x5` (31 entries) | `128x128` |
| `table2-compendium-atlas.png` | `896x512` | `7x4` (23 entries) | `128x128` |
| `table3-compendium-atlas.png` | `896x512` | `7x4` (25 entries) | `128x128` |
| `table4-compendium-atlas.png` | `896x640` | `7x5` (30 entries) | `128x128` |
| `table5-compendium-atlas.png` | `896x640` | `7x5` (32 entries) | `128x128` |
| `table2-boss-sheet.png` | `1344x756` | `4x2` (8 poses) | `336x378` |
| `table4-boss-sheet.png` | `1344x756` | `4x2` (8 poses) | `336x378` |
| `table5-boss-sheet.png` | `1200x1600` | `3x4` (12 poses) | `400x400` |
| `table5-plunger-prop.png` | `512x144` | `8x1` prop strip | `64x144` |
| `table5-spinner-prop.png` | `516x48` | `6x1` spinner strip | `86x48` |

## Cleanliness Guard

Run `npm test` to execute `src/game/__tests__/CleanBaseline.test.ts`, which verifies that every placeholder PNG matches its exact IHDR pixel dimensions and that no third-party franchise identifiers exist in filenames or text files.
