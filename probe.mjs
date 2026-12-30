import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--disable-blink-features=AutomationControlled'] });
const ctx = await b.newContext({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36', locale: 'uk-UA', timezoneId: 'Europe/Kyiv' });
async function site(h) {
  const p = await ctx.newPage(); const log = [];
  p.on('response', r => log.push(`${r.status()} ${r.request().resourceType()} ${r.url().slice(0, 110)}`));
  p.on('requestfailed', r => log.push(`FAILED ${r.failure()?.errorText} ${r.url().slice(0, 110)}`));
  p.on('pageerror', e => log.push('JSERR ' + e.message.slice(0, 160)));
  try {
    const r = await p.goto(`https://www.${h}/ua/shutdowns`, { waitUntil: 'domcontentloaded', timeout: 40000 });
    log.push('HEADERS ' + JSON.stringify(r.headers()).slice(0, 900));
    await p.waitForTimeout(15000);
  } catch (e) { log.push('GOTO ' + e.message.slice(0, 200)); }
  const html = await p.content().catch(e => String(e));
  const v = await p.evaluate(() => typeof DisconSchedule === 'undefined' ? 'undefined' : Object.keys(DisconSchedule).join()).catch(e => String(e));
  console.log(`##### ${h} title=${await p.title().catch(() => '?')} len=${html.length} DisconSchedule=${v}\n${log.slice(0, 25).join('\n')}\nHTML ${html.replace(/\s+/g, ' ').slice(0, 1200)}\nMENTIONS ${[...html.matchAll(/.{60}DisconSchedule.{100}/g)].slice(0, 5).map(m => m[0]).join(' || ')}`);
}
async function api(u) {
  try { const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); const t = await r.text(); console.log(`##### ${r.status} ${u} len=${t.length}\n${t.slice(0, 2500)}`); } catch (e) { console.log('#####', u, e.message, e.cause?.code); }
}
const Y = 'https://app.yasno.ua/api/blackout-service/public/shutdowns';
await Promise.all([...['dtek-kem.com.ua', 'dtek-krem.com.ua', 'dtek-oem.com.ua', 'dtek-dnem.com.ua'].map(site),
  api(`${Y}/addresses/v2/regions`), api(`${Y}/regions/25/dsos/902/planned-outages`), api(`${Y}/regions/3/dsos/301/planned-outages`)]);
await b.close();
