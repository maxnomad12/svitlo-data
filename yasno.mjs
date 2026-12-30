// Backup source for Kyiv and Dnipro when dtek-*.com.ua refuses us. Groups are numbered as at DTEK.
const API = 'https://app.yasno.ua/api/blackout-service/public/shutdowns';
const HALF = { NotPlanned: 'yes', Definite: 'no', Possible: 'maybe' };
const HOUR = { 'yes,yes': 'yes', 'no,no': 'no', 'no,yes': 'first', 'yes,no': 'second', 'maybe,maybe': 'maybe', 'maybe,yes': 'mfirst', 'yes,maybe': 'msecond' };
// DTEK's own wording, as the app already receives it.
const EMERGENCY = 'За наказом НЕК Укренерго введені екстрені відключення електроенергії.  \n\nГрафіки відключень при цьому не діють.  Будь ласка, розумно споживайте електроенергію, щоб допомогти стабілізувати енергосистему.';

// Slots are minutes of the day. Anything unexpected throws: no schedule is better than a wrong one.
export function toHours(slots) {
  const half = Array(48).fill(null);
  for (const s of slots) {
    if (!HALF[s.type] || !(s.end > s.start) || s.start % 30 || s.end % 30 || s.start < 0 || s.end > 1440) throw new Error(`unexpected slot ${JSON.stringify(s)}`);
    half.fill(HALF[s.type], s.start / 30, s.end / 30);
  }
  if (half.includes(null)) throw new Error('slots do not cover the day');
  return Array.from({ length: 24 }, (_, i) => {
    const h = HOUR[`${half[2 * i]},${half[2 * i + 1]}`];
    // One hour can't say "certain + possible": warn about the certain part.
    return h || 'no';
  });
}

function kyivTime(iso) {
  return new Date(iso).toLocaleString('uk-UA', { timeZone: 'Europe/Kyiv', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', '');
}

// `previous` is the last published file: during emergency shutdowns there are no hours, so its days stay.
export function convert(json, previous) {
  const days = new Map();
  let emergency = false, updated = '';
  for (const [group, g] of Object.entries(json)) {
    if (g.updatedOn > updated) updated = g.updatedOn;
    for (const d of [g.today, g.tomorrow]) {
      if (d?.status === 'EmergencyShutdowns') emergency = true;
      if (d?.status !== 'ScheduleApplies') continue;
      const date = Date.parse(d.date) / 1000;
      if (!days.has(date)) days.set(date, {});
      days.get(date)[`GPV${group}`] = toHours(d.slots);
    }
  }
  if (!days.size && !emergency) return null;
  return {
    source: 'yasno.ua',
    updated: updated ? kyivTime(updated) : '',
    notice: emergency ? EMERGENCY : null,
    days: days.size ? [...days].sort((a, b) => a[0] - b[0]).map(([date, groups]) => ({ date, groups })) : previous?.days || [],
  };
}

export async function fetchYasno({ region, dso }, previous) {
  const r = await fetch(`${API}/regions/${region}/dsos/${dso}/planned-outages`, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return convert(await r.json(), previous);
}
