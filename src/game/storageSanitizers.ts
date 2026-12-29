/**
 * Shared prototype-safe sanitizers for untrusted JSON loaded from client storage.
 */

export function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function toFiniteNumber(v: unknown): number | null {
  if (typeof v === 'number') {
    return Number.isFinite(v) ? v : null;
  }
  if (typeof v === 'string') {
    const trimmed = v.trim();
    if (trimmed === '') return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

export function safeInt(v: unknown, min: number, max: number, fallback = min): number {
  const n = toFiniteNumber(v);
  if (n === null) return fallback;
  const floored = Math.floor(n);
  if (floored < min) return min;
  if (floored > max) return max;
  return floored;
}

export function safeFloat(v: unknown, min: number, max: number, fallback = min): number {
  const n = toFiniteNumber(v);
  if (n === null) return fallback;
  if (n < min) return min;
  if (n > max) return max;
  return n;
}

export function safeBool(v: unknown, fallback = false): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

export function isIsoDateKey(v: unknown): v is string {
  if (typeof v !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!match) return false;
  const month = Number(match[2]);
  const day = Number(match[3]);
  return month >= 1 && month <= 12 && day >= 1 && day <= 31;
}

export function sanitizeStringSet(v: unknown, allowed: ReadonlySet<string>): string[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of v) {
    if (typeof item !== 'string') continue;
    if (!allowed.has(item) || seen.has(item)) continue;
    seen.add(item);
    out.push(item);
  }
  return out;
}

export function sanitizeConsumablePurchases(
  v: unknown,
  allowedIds: ReadonlySet<string>,
): Record<string, number> {
  const out: Record<string, number> = {};
  if (!isPlainObject(v)) return out;
  for (const id of allowedIds) {
    if (!Object.prototype.hasOwnProperty.call(v, id)) continue;
    const count = safeInt(v[id], 0, 99, 0);
    if (count > 0) {
      out[id] = count;
    }
  }
  return out;
}
