// Writes changed groups (env CHANGES, from changes.mjs) to the app's CloudKit public database.
// Apple then sends a push to every device subscribed to that group. Does nothing until the key is set up.
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

const HOST = 'https://api.apple-cloudkit.com';
const BATCH = 200; // CloudKit limit per request

export function sign(privateKey, path, body, date) {
  const digest = crypto.createHash('sha256').update(body).digest('base64');
  return crypto.sign('sha256', Buffer.from(`${date}:${digest}:${path}`), privateKey).toString('base64');
}

export async function send(changes, { container, keyId, privateKey, environment = 'production' }, fetchFn = fetch, wait = 5000) {
  const call = async (operation, payload) => {
    const path = `/database/1/${container}/${environment}/public/records/${operation}`;
    const body = JSON.stringify(payload);
    for (let attempt = 1; ; attempt++) {
      const date = new Date().toISOString().replace(/\.\d{3}/, '');
      let error;
      try {
        const res = await fetchFn(HOST + path, {
          method: 'POST', body,
          headers: {
            'Content-Type': 'application/json',
            'X-Apple-CloudKit-Request-KeyID': keyId,
            'X-Apple-CloudKit-Request-ISO8601Date': date,
            'X-Apple-CloudKit-Request-SignatureV1': sign(privateKey, path, body, date),
          },
        });
        if (res.ok) return (await res.json()).records;
        error = new Error(`CloudKit ${operation}: ${res.status} ${await res.text()}`);
        if (res.status < 500 && res.status !== 429) attempt = 3;
      } catch (e) { error = e; }
      if (attempt >= 3) throw error;
      await new Promise(r => setTimeout(r, wait));
    }
  };

  let sent = 0;
  const failed = [];
  for (let i = 0; i < changes.length; i += BATCH) {
    const batch = changes.slice(i, i + BATCH);
    const current = await call('lookup', { records: batch.map(c => ({ recordName: c.key })) });
    for (const r of current) if (r.serverErrorCode && r.serverErrorCode !== 'NOT_FOUND') failed.push(r);
    const known = new Map(current.map(r => [r.recordName, r.fields?.hash?.value]));
    // The "old" files can come from a stale cache, so skip a change that was already announced.
    const fresh = batch.filter(c => known.get(c.key) !== c.hash);
    if (!fresh.length) continue;
    const saved = await call('modify', {
      operations: fresh.map(c => ({
        operationType: 'forceUpdate',
        record: {
          recordType: 'ScheduleChange', recordName: c.key,
          fields: { key: { value: c.key }, hash: { value: c.hash }, changedAt: { value: Date.now() } },
        },
      })),
    });
    for (const r of saved) r.serverErrorCode ? failed.push(r) : sent++;
  }
  if (failed.length) throw new Error(`CloudKit refused ${failed.length} records: ${JSON.stringify(failed.slice(0, 3))}`);
  return sent;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { CHANGES, CLOUDKIT_CONTAINER, CLOUDKIT_KEY_ID, CLOUDKIT_PRIVATE_KEY, CLOUDKIT_ENVIRONMENT } = process.env;
  if (!CLOUDKIT_CONTAINER || !CLOUDKIT_KEY_ID || !CLOUDKIT_PRIVATE_KEY) {
    console.log('CloudKit is not set up, no pushes sent');
  } else {
    const changes = JSON.parse(CHANGES || '[]');
    const sent = await send(changes, {
      container: CLOUDKIT_CONTAINER, keyId: CLOUDKIT_KEY_ID, privateKey: CLOUDKIT_PRIVATE_KEY,
      environment: CLOUDKIT_ENVIRONMENT || 'production',
    });
    console.log(`${changes.length} groups changed, ${sent} announced`);
  }
}
