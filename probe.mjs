const get = async u => { const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); return [r, await r.json()]; };
const P = 'https://maxnomad12.github.io/svitlo-data/', Y = 'https://app.yasno.ua/api/blackout-service/public/shutdowns';
const pub = {};
await Promise.all(['kyiv', 'kyiv-oblast', 'odesa', 'dnipro'].map(async f => {
  const [r, j] = await get(P + f + '.json'); pub[f] = j;
  const g = j.days[0]?.groups || {};
  console.log(`##### ${f} lastmod=${r.headers.get('last-modified')} fetched=${new Date(j.fetched * 1000).toISOString()} updated=${j.updated} days=${j.days.map(d => new Date(d.date * 1000).toISOString())}\nnotice=${(j.notice || '').slice(0, 500)}\ngroups=${Object.keys(g)}\nvalues=${JSON.stringify(Object.values(g).flat().reduce((a, v) => (a[v] = (a[v] || 0) + 1, a), {}))}`);
}));
for (const [f, u] of [['kyiv', '/regions/25/dsos/902'], ['dnipro', '/regions/3/dsos/301'], [null, '/regions/3/dsos/303']]) {
  const [, j] = await get(Y + u + '/planned-outages');
  const k = Object.keys(j), old = Object.keys(pub[f]?.days[0]?.groups || {}).map(s => s.replace('GPV', ''));
  console.log(`##### yasno ${u} groups=${k}\nmissing=${old.filter(x => !k.includes(x))} extra=${k.filter(x => !old.includes(x))}`);
  const c = {}; for (const v of Object.values(j)) for (const d of ['today', 'tomorrow']) { const s = `${d} ${v[d]?.status} ${[...new Set((v[d]?.slots || []).map(x => x.type))]}`; c[s] = (c[s] || 0) + 1; }
  console.log(JSON.stringify(c), JSON.stringify(Object.values(j).find(v => v.today?.slots?.length)?.today || null));
}
