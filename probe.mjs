const strip = h => h.replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
const U = ['https://kolybude.com/robots.txt', 'https://kolybude.com/partner-api', 'https://kolybude.com/odesa', 'https://kolybude.com/kyiv-oblast', 'https://t.me/s/dtek_ua', 'https://www.dtek-krem.com.ua/robots.txt'];
await Promise.all(U.map(async u => {
  try {
    const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); const h = await r.text(); let t = strip(h);
    if (u.includes('t.me')) t = [...h.matchAll(/tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>[\s\S]*?datetime="([^"]+)"/g)].map(m => `\n[${m[2]}] ${strip(m[1]).slice(0, 500)}`).join('');
    console.log(`PROBE ${r.status} ${u} len=${h.length}\n${t.slice(0, 5000)}`);
  } catch (e) { console.log('PROBE', u, e.message); }
}));
console.log('PROBE END');
