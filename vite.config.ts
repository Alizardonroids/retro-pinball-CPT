import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { syncChangelog } from './scripts/sync-changelog.mjs';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8')) as {
  version: string;
};

function syncServiceWorkerVersion(version: string): Plugin {
  return {
    name: 'sync-service-worker-version',
    apply: 'build',
    closeBundle() {
      const swPath = path.join(rootDir, 'dist', 'sw.js');
      const content = fs.readFileSync(swPath, 'utf8');
      const cacheNamePattern = /const CACHE_NAME = 'retro-pinball-baseline-v[^']*';/;
      const coreAssetsPattern = /const CORE_ASSETS = \[[^\]]*\];/;
      if (!cacheNamePattern.test(content)) {
        throw new Error('Could not find CACHE_NAME declaration in dist/sw.js');
      }
      if (!coreAssetsPattern.test(content)) {
        throw new Error('Could not find CORE_ASSETS declaration in dist/sw.js');
      }
      const assetsDir = path.join(rootDir, 'dist', 'assets');
      const shellAssetFiles = fs
        .readdirSync(assetsDir)
        .filter(
          (f) =>
            (f.endsWith('.js') || f.endsWith('.css')) &&
            fs.statSync(path.join(assetsDir, f)).isFile(),
        )
        .sort();
      if (shellAssetFiles.length === 0) {
        throw new Error('No built JS/CSS asset files found in dist/assets');
      }
      const precacheAssets = ['/', '/manifest.webmanifest', ...shellAssetFiles.map((f) => `/assets/${f}`)];
      const updated = content
        .replace(cacheNamePattern, `const CACHE_NAME = 'retro-pinball-baseline-v${version}';`)
        .replace(coreAssetsPattern, `const CORE_ASSETS = ${JSON.stringify(precacheAssets)};`);
      fs.writeFileSync(swPath, updated, 'utf8');
    },
  };
}

function syncReleaseNotesPlugin(): Plugin {
  let isBuild = false;
  return {
    name: 'sync-release-notes',
    configResolved(config) {
      isBuild = config.command === 'build';
    },
    buildStart() {
      if (isBuild) {
        syncChangelog({ rootDir, write: true, enforceVersionMatch: true });
      }
    },
    configureServer(server) {
      const runDevSync = () => {
        try {
          const res = syncChangelog({ rootDir, write: true, enforceVersionMatch: false });
          if (res.changed) {
            server.config.logger.info(
              `[sync-changelog] Regenerated generatedChangelog.ts (${res.entries.length} entries)`,
            );
          }
        } catch (err) {
          server.config.logger.warn(
            `[sync-changelog] ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      };
      runDevSync();
      const changelogPath = path.join(rootDir, 'CHANGELOG.md');
      server.watcher.add(changelogPath);
      server.watcher.on('change', (changedPath) => {
        if (path.resolve(changedPath) === path.resolve(changelogPath)) {
          runDevSync();
        }
      });
    },
  };
}

function enforceAcyclicChunks(): Plugin {
  return {
    name: 'enforce-acyclic-chunks',
    apply: 'build',
    generateBundle(_options, bundle) {
      const graph = new Map<string, string[]>();
      for (const item of Object.values(bundle)) {
        if (item.type === 'chunk') {
          graph.set(item.fileName, item.imports);
        }
      }
      const state = new Map<string, number>();
      const stack: string[] = [];

      const dfs = (node: string): void => {
        state.set(node, 1);
        stack.push(node);
        const deps = graph.get(node) ?? [];
        for (const dep of deps) {
          if (!graph.has(dep)) continue;
          const depState = state.get(dep) ?? 0;
          if (depState === 1) {
            const cycleStart = stack.indexOf(dep);
            const cycle = [...stack.slice(cycleStart), dep];
            throw new Error(`Circular static chunk dependency detected: ${cycle.join(' -> ')}`);
          }
          if (depState === 0) {
            dfs(dep);
          }
        }
        stack.pop();
        state.set(node, 2);
      };

      for (const fileName of graph.keys()) {
        if ((state.get(fileName) ?? 0) === 0) {
          dfs(fileName);
        }
      }
    },
  };
}

export default defineConfig({
  plugins: [syncReleaseNotesPlugin(), syncServiceWorkerVersion(pkg.version), enforceAcyclicChunks()],
  server: {
    host: process.env.VITE_LAN ? true : 'localhost',
    port: 5173,
    strictPort: false,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const norm = id.replace(/\\/g, '/');
          if (norm.includes('/node_modules/matter-js/')) {
            return 'vendor-matter';
          }
          if (
            norm.includes('/src/config/') ||
            norm.includes('/src/game/storageSanitizers.ts') ||
            norm.includes('/src/game/BallRoll.ts') ||
            norm.includes('/src/game/CatchPatrol.ts') ||
            norm.includes('/src/game/Camera.ts') ||
            norm.includes('/src/game/BossArenaConfig.ts') ||
            norm.includes('/src/input/HapticsManager.ts') ||
            norm.includes('/src/render/PixelFont.ts') ||
            norm.includes('/src/render/MissionBeaconRenderer.ts') ||
            norm.includes('/src/render/BallRenderer.ts') ||
            norm.includes('/src/render/CrewSyncBallSprites.ts') ||
            norm.includes('/src/render/FlipperRenderer.ts') ||
            norm.includes('/src/render/CenterRouletteRenderer.ts') ||
            norm.includes('/src/render/CenterStageOrbRenderer.ts') ||
            norm.includes('/src/render/CaptureEncounterRenderer.ts') ||
            norm.includes('/src/render/EmblemSaverRenderer.ts') ||
            norm.includes('/src/render/ArcLetterRenderer.ts')
          ) {
            return 'core-shared';
          }
          if (norm.includes('/src/audio/')) {
            return 'audio-engine';
          }
          if (
            norm.includes('CompendiumData.ts') ||
            norm.includes('/src/game/CompendiumStore.ts') ||
            norm.includes('/src/game/UpgradeSystem.ts') ||
            norm.includes('/src/render/SpecimenSpriteRenderer.ts') ||
            norm.includes('/src/render/SpecimenAtlasRenderer.ts')
          ) {
            return 'compendium-sprites';
          }
          if (
            norm.includes('/src/game/AchievementData.ts') ||
            norm.includes('/src/game/AchievementStore.ts') ||
            norm.includes('/src/game/CptMissionController.ts') ||
            norm.includes('/src/game/MissionLogStore.ts') ||
            norm.includes('/src/game/ToolsetRackStore.ts') ||
            norm.includes('/src/game/DailyChallenge.ts') ||
            norm.includes('/src/game/ItemShopStore.ts') ||
            norm.includes('/src/game/GameState.ts') ||
            norm.includes('/src/game/TableRegistry.ts') ||
            norm.includes('/src/game/BossArenaEngine.ts') ||
            norm.includes('/src/render/BossArenaRenderer.ts') ||
            norm.includes('/src/render/Table2BossSprite.ts') ||
            norm.includes('/src/render/Table3BossSprite.ts') ||
            norm.includes('/src/render/Table4BossSprite.ts') ||
            norm.includes('/src/render/Table5BossSprite.ts') ||
            norm.includes('/src/render/UpgradeModeRenderer.ts') ||
            norm.includes('/src/render/HudRenderer.ts') ||
            norm.includes('/src/input/InputManager.ts')
          ) {
            return 'game-core';
          }
          if (
            norm.includes('/Table1Engine') ||
            norm.includes('/Table1Renderer') ||
            norm.includes('/Table1OverlayAssets')
          ) {
            return 'table-1';
          }
          if (
            norm.includes('/Table2Engine') ||
            norm.includes('/Table2Renderer') ||
            norm.includes('/Table2SpriteSheets') ||
            norm.includes('/Table2OverlayAssets')
          ) {
            return 'table-2';
          }
          if (
            norm.includes('/Table3Engine') ||
            norm.includes('/Table3Renderer') ||
            norm.includes('/Table3SpriteSheets') ||
            norm.includes('/Table3OverlayAssets')
          ) {
            return 'table-3';
          }
          if (
            norm.includes('/Table4Engine') ||
            norm.includes('/Table4Renderer') ||
            norm.includes('/Table4SpriteSheets') ||
            norm.includes('/Table4OverlayAssets') ||
            norm.includes('/Table4ScenarioAssets') ||
            norm.includes('/Table4ScenarioSelectorRenderer')
          ) {
            return 'table-4';
          }
          if (
            norm.includes('/Table5Engine') ||
            norm.includes('/Table5Renderer') ||
            norm.includes('/Table5SpriteSheets') ||
            norm.includes('/Table5OverlayAssets') ||
            norm.includes('/Table5FacilityAssets') ||
            norm.includes('/Table5FacilitySelectorRenderer')
          ) {
            return 'table-5';
          }
          if (
            norm.includes('/src/ui/') ||
            norm.includes('/src/render/TitleAttractRenderer.ts') ||
            norm.includes('/src/render/MissionEmblemRenderer.ts')
          ) {
            return 'ui-modals';
          }
          return undefined;
        },
      },
    },
  },
});
