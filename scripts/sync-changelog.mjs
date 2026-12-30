import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_MIN_VERSION = '1.0.0';
const GENERATED_REL_PATH = path.join('src', 'config', 'generatedChangelog.ts');

const VALID_BADGES = new Set([
  'NEW',
  'TABLE1',
  'TABLE2',
  'TABLE3',
  'TABLE4',
  'TABLE5',
  'AUDIO',
  'FEEL',
  'MODES',
]);

const TABLE_KEYWORDS = {
  TABLE1: ['table 1', 'table1', 'zone 01', 'boss 01'],
  TABLE2: ['table 2', 'table2', 'zone 02', 'boss 02'],
  TABLE3: ['table 3', 'table3', 'zone 03', 'boss 03'],
  TABLE4: ['table 4', 'table4', 'zone 04', 'boss 04'],
  TABLE5: ['table 5', 'table5', 'zone 05', 'boss 05'],
  AUDIO: ['audio', 'soundtrack', 'music', 'jukebox', 'lo-fi', 'sfx'],
  MODES: ['compendium', 'capture mode', 'upgrade mode', 'item shop', 'boss arena', 'daily'],
  FEEL: ['physics', 'flipper', 'plunger', 'slingshot', 'spinner', 'placeholder'],
};

function parseVersionTuple(version) {
  const parts = String(version).replace(/^v/i, '').split('.').map((p) => Number.parseInt(p, 10) || 0);
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

function compareSemverGte(a, b) {
  const pa = parseVersionTuple(a);
  const pb = parseVersionTuple(b);
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] > pb[i];
  }
  return true;
}

function inferBadge(rawText) {
  const explicit = rawText.match(/<!--\s*badge:\s*([A-Z0-9]+)\s*-->/i);
  if (explicit && VALID_BADGES.has(explicit[1].toUpperCase())) {
    return explicit[1].toUpperCase();
  }
  const lower = rawText.toLowerCase();
  for (const [badge, keywords] of Object.entries(TABLE_KEYWORDS)) {
    if (keywords.some((kw) => lower.includes(kw))) {
      return badge;
    }
  }
  return 'NEW';
}

function stripBadgeComments(text) {
  return text
    .replace(/<!--\s*badge:\s*[A-Z0-9]+\s*-->/gi, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildCleanHeadline(text, fallback) {
  if (!text) return fallback;
  const maxLen = 68;
  if (text.length <= maxLen) return text;
  const sliced = text.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  const trimmed = lastSpace > 24 ? sliced.slice(0, lastSpace) : sliced;
  return `${trimmed.replace(/[,;:–—-]+$/, '').trim()}…`;
}

export function parseChangelogMarkdown(markdown, minVersion = DEFAULT_MIN_VERSION) {
  const sections = markdown.split(/^##\s+/m).slice(1);
  const entries = [];

  for (const section of sections) {
    const lines = section.split(/\r?\n/);
    const heading = lines[0]?.trim() ?? '';
    const match = heading.match(/^\[([^\]]+)\](?:\s*-\s*(\d{4}-\d{2}-\d{2}))?/);
    if (!match) continue;
    const version = match[1].trim();
    const date = match[2] ?? '';
    if (!compareSemverGte(version, minVersion)) continue;

    const body = lines.slice(1).join('\n');
    const bullets = [];
    for (const line of lines.slice(1)) {
      const bm = line.match(/^\s*[-*]\s+(.+)/);
      if (bm) {
        bullets.push(bm[1].trim());
      }
    }
    const badge = inferBadge(body);
    const cleanedHighlights = bullets.map(stripBadgeComments).filter(Boolean);
    const headline = buildCleanHeadline(cleanedHighlights[0], `Release v${version}`);

    entries.push({
      version,
      date,
      headline,
      badge,
      highlights: cleanedHighlights,
    });
  }

  return entries;
}

function formatGeneratedModule(entries) {
  const serialized = JSON.stringify(entries, null, 2);
  return `// AUTO-GENERATED from CHANGELOG.md by scripts/sync-changelog.mjs — DO NOT EDIT MANUALLY.
// Run \`npm run sync-changelog\` (also runs automatically on dev/build).

import type { ReleaseNoteEntry } from './releaseNotes';

export const GENERATED_CHANGELOG_NOTES: readonly ReleaseNoteEntry[] = ${serialized};
`;
}

export function getTopChangelogVersion(markdown) {
  const m = markdown.match(/^## \[([^\]]+)\](?:\s*-\s*(\d{4}-\d{2}-\d{2}))?/m);
  return m ? m[1].trim() : null;
}

export function verifyThreeWayVersionSync(rootDir) {
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  const pkgVersion = String(pkg.version ?? '').trim();

  const constantsSrc = fs.readFileSync(path.join(rootDir, 'src', 'config', 'constants.ts'), 'utf8');
  const appMatch = constantsSrc.match(/export const APP_VERSION = '([^']+)';/);
  if (!appMatch) {
    throw new Error('Could not find APP_VERSION declaration in src/config/constants.ts');
  }
  const appVersion = appMatch[1].trim();

  const changelogSrc = fs.readFileSync(path.join(rootDir, 'CHANGELOG.md'), 'utf8');
  const changelogTopVersion = getTopChangelogVersion(changelogSrc);
  if (!changelogTopVersion) {
    throw new Error('Could not find top "## [X.Y.Z]" heading in CHANGELOG.md');
  }

  if (pkgVersion !== appVersion || pkgVersion !== changelogTopVersion) {
    throw new Error(
      `Release version mismatch detected! All 3 files must match:\n` +
        `  - package.json:             ${pkgVersion}\n` +
        `  - src/config/constants.ts:  ${appVersion}\n` +
        `  - CHANGELOG.md (top entry): ${changelogTopVersion}`,
    );
  }

  return { version: pkgVersion, changelogSrc };
}

export function syncChangelog({
  rootDir = process.cwd(),
  write = true,
  enforceVersionMatch = true,
  minVersion = DEFAULT_MIN_VERSION,
} = {}) {
  let version;
  let changelogSrc;

  if (enforceVersionMatch) {
    const verified = verifyThreeWayVersionSync(rootDir);
    version = verified.version;
    changelogSrc = verified.changelogSrc;
  } else {
    changelogSrc = fs.readFileSync(path.join(rootDir, 'CHANGELOG.md'), 'utf8');
    version = getTopChangelogVersion(changelogSrc) ?? '';
  }

  const entries = parseChangelogMarkdown(changelogSrc, minVersion);
  const content = formatGeneratedModule(entries);
  const outPath = path.join(rootDir, GENERATED_REL_PATH);
  let changed = false;

  if (write) {
    const existing = fs.existsSync(outPath) ? fs.readFileSync(outPath, 'utf8') : null;
    if (existing !== content) {
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, content, 'utf8');
      changed = true;
    }
  }

  return { version, entries, outPath, changed };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const result = syncChangelog({ rootDir, write: true, enforceVersionMatch: true });
  console.log(
    `[sync-changelog] Verified v${result.version} (${result.entries.length} entries >= ${DEFAULT_MIN_VERSION}, ${result.changed ? 'updated' : 'up-to-date'}).`,
  );
}
