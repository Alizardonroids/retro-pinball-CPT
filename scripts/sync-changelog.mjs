import { execFileSync } from 'node:child_process';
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

export function getUndocumentedGitCommits(rootDir) {
  try {
    const lastChangelogHash = execFileSync(
      'git',
      ['log', '-n', '1', '--format=%H', '--', 'CHANGELOG.md'],
      { cwd: rootDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
    ).trim();
    if (!lastChangelogHash) {
      return { supported: true, lastChangelogHash: null, commits: [], changelogDirty: false };
    }
    const statusOut = execFileSync(
      'git',
      ['status', '--porcelain', '--', 'CHANGELOG.md'],
      { cwd: rootDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
    ).trim();
    const logOut = execFileSync(
      'git',
      ['log', `${lastChangelogHash}..HEAD`, '--format=%h%x09%ad%x09%s', '--date=short'],
      { cwd: rootDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
    ).trim();
    const commits = logOut
      ? logOut.split(/\r?\n/).map((line) => {
          const [hash = '', date = '', subject = ''] = line.split('\t');
          return { hash, date, subject };
        })
      : [];
    return {
      supported: true,
      lastChangelogHash,
      commits,
      changelogDirty: statusOut.length > 0,
    };
  } catch {
    return { supported: false, lastChangelogHash: null, commits: [], changelogDirty: false };
  }
}

export function inferCommitBadge(subject) {
  const lower = String(subject).toLowerCase();
  if (lower.includes('audio') || lower.includes('soundtrack') || lower.includes('music')) return 'AUDIO';
  if (lower.includes('table1') || lower.includes('threat hunt')) return 'TABLE1';
  if (lower.includes('table2') || lower.includes('pentest')) return 'TABLE2';
  if (lower.includes('table3') || lower.includes('dfir') || lower.includes('incident')) return 'TABLE3';
  if (lower.includes('table4')) return 'TABLE4';
  if (lower.includes('table5') || lower.includes('ot/ics') || lower.includes('scada')) return 'TABLE5';
  if (lower.includes('mode') || lower.includes('armory') || lower.includes('mission')) return 'MODES';
  if (lower.includes('feel') || lower.includes('hud') || lower.includes('ui')) return 'FEEL';
  return 'NEW';
}

export function formatDraftChangelogBullets(commits) {
  return commits
    .map((c) => `- <!-- badge: ${inferCommitBadge(c.subject)} --> ${c.subject} (\`${c.hash}\`)`)
    .join('\n');
}

export function checkGitDrift(rootDir) {
  const verified = verifyThreeWayVersionSync(rootDir);
  const entries = parseChangelogMarkdown(verified.changelogSrc, DEFAULT_MIN_VERSION);
  const expectedGenerated = formatGeneratedModule(entries);
  const outPath = path.join(rootDir, GENERATED_REL_PATH);
  const existingGenerated = fs.existsSync(outPath) ? fs.readFileSync(outPath, 'utf8') : null;
  if (existingGenerated !== expectedGenerated) {
    throw new Error(
      `generatedChangelog.ts is out of sync with CHANGELOG.md.\nRun \`npm run sync-changelog\` to regenerate it.`,
    );
  }

  const gitInfo = getUndocumentedGitCommits(rootDir);
  if (gitInfo.supported && gitInfo.commits.length > 0 && !gitInfo.changelogDirty) {
    const list = gitInfo.commits.map((c) => `  - ${c.hash} (${c.date}) ${c.subject}`).join('\n');
    throw new Error(
      `Changelog drift detected! ${gitInfo.commits.length} commit(s) landed since the last CHANGELOG.md update (${gitInfo.lastChangelogHash?.slice(0, 7)}):\n` +
        `${list}\nRun \`npm run changelog:draft\` to generate draft entries, update CHANGELOG.md, bump version, and run \`npm run sync-changelog\`.`,
    );
  }

  return {
    version: verified.version,
    entryCount: entries.length,
    undocumentedCount: gitInfo.commits.length,
    changelogDirty: gitInfo.changelogDirty,
    gitSupported: gitInfo.supported,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = new Set(process.argv.slice(2));
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

  if (args.has('--draft-unreleased')) {
    const info = getUndocumentedGitCommits(rootDir);
    if (!info.supported) {
      console.log('[sync-changelog] Git unavailable; cannot draft unreleased commits.');
    } else if (info.commits.length === 0) {
      console.log('[sync-changelog] No undocumented commits since the last CHANGELOG.md update.');
    } else {
      console.log(formatDraftChangelogBullets(info.commits));
    }
  } else if (args.has('--check-git-drift')) {
    const res = checkGitDrift(rootDir);
    if (res.undocumentedCount > 0 && res.changelogDirty) {
      console.log(
        `[sync-changelog] Check passed for v${res.version} (pending CHANGELOG.md edits cover ${res.undocumentedCount} commit(s)).`,
      );
    } else {
      console.log(
        `[sync-changelog] Drift check passed: v${res.version} (${res.entryCount} entries, zero undocumented commits).`,
      );
    }
  } else {
    const result = syncChangelog({ rootDir, write: true, enforceVersionMatch: true });
    console.log(
      `[sync-changelog] Verified v${result.version} (${result.entries.length} entries >= ${DEFAULT_MIN_VERSION}, ${result.changed ? 'updated' : 'up-to-date'}).`,
    );
  }
}
