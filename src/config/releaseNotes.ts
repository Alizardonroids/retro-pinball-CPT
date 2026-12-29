import { GENERATED_CHANGELOG_NOTES } from './generatedChangelog';

export type ReleaseNoteBadge =
  | 'NEW'
  | 'TABLE1'
  | 'TABLE2'
  | 'TABLE3'
  | 'TABLE4'
  | 'TABLE5'
  | 'AUDIO'
  | 'FEEL'
  | 'MODES';

export interface ReleaseNoteEntry {
  readonly version: string;
  readonly date: string;
  readonly headline: string;
  readonly badge: ReleaseNoteBadge;
  readonly highlights: readonly string[];
}

export const CHANGELOG_SEEN_VERSION_KEY = 'retro-pinball-baseline:changelog_seen:v1';

export const CURATED_RELEASE_NOTES: readonly ReleaseNoteEntry[] = [];

function parseVersionTuple(version: string): readonly [number, number, number] {
  const parts = version.replace(/^v/i, '').split('.').map((p) => Number.parseInt(p, 10) || 0);
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

function compareSemverDesc(a: string, b: string): number {
  const pa = parseVersionTuple(a);
  const pb = parseVersionTuple(b);
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pb[i] - pa[i];
  }
  return 0;
}

const mergedReleaseNotes = new Map<string, ReleaseNoteEntry>();
for (const entry of GENERATED_CHANGELOG_NOTES) {
  mergedReleaseNotes.set(entry.version, entry);
}
for (const entry of CURATED_RELEASE_NOTES) {
  mergedReleaseNotes.set(entry.version, entry);
}

export const RELEASE_NOTES: readonly ReleaseNoteEntry[] = [...mergedReleaseNotes.values()].sort(
  (a, b) => compareSemverDesc(a.version, b.version),
);

export function hasUnseenReleaseNotes(currentVersion: string): boolean {
  try {
    return window.localStorage.getItem(CHANGELOG_SEEN_VERSION_KEY) !== currentVersion;
  } catch {
    return false;
  }
}

export function markReleaseNotesSeen(currentVersion: string): void {
  try {
    window.localStorage.setItem(CHANGELOG_SEEN_VERSION_KEY, currentVersion);
  } catch {
    // Ignore storage errors in restricted contexts
  }
}
