// Finds groups whose outage hours changed since the last published files.
// Usage: node changes.mjs <old dir> <new dir>  → JSON [{ key, hash }], key e.g. "kyiv-15.1"
import crypto from 'node:crypto';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const PREFIXES = ['kyiv', 'kyiv-oblast', 'odesa', 'dnipro'];

// Only days present in both files count: a newly published day is not a change. Past hours are ignored.
export function findChanges(prefix, before, after, now = Date.now() / 1000) {
  // DTEK and YASNO may describe the same day differently: a switch of source is not a change.
  if (before.source !== after.source) return [];
  const old = new Map(before.days.map(d => [d.date, d.groups]));
  const changed = new Map();
  for (const d of after.days) {
    const was = old.get(d.date);
    if (!was) continue;
    for (const [group, hours] of Object.entries(d.groups)) {
      if (!was[group]) continue;
      if (!hours.some((h, i) => h !== was[group][i] && d.date + (i + 1) * 3600 > now)) continue;
      changed.set(group, [...(changed.get(group) || []), [d.date, hours]]);
    }
  }
  return [...changed].map(([group, days]) => ({
    key: `${prefix}-${group.replace(/^GPV/, '')}`,
    hash: crypto.createHash('sha256').update(JSON.stringify(days)).digest('hex'),
  }));
}

function read(path) {
  try {
    const json = JSON.parse(fs.readFileSync(path, 'utf8'));
    return Array.isArray(json.days) ? json : null;
  } catch { return null; }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [oldDir, newDir] = process.argv.slice(2);
  const all = [];
  for (const p of PREFIXES) {
    const before = read(`${oldDir}/${p}.json`), after = read(`${newDir}/${p}.json`);
    if (before && after) all.push(...findChanges(p, before, after));
  }
  console.log(JSON.stringify(all));
}
