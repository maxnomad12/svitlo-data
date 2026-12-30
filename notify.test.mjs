import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { findChanges } from './changes.mjs';
import { send } from './push.mjs';

const D = 1798408800, H = 3600;
const hours = (over = {}) => Array.from({ length: 24 }, (_, i) => over[i] || 'yes');
const file = (...days) => ({ days: days.map(([date, groups]) => ({ date, groups })) });
const find = (a, b, now = D + 10 * H) => findChanges('kyiv', a, b, now);

test('reports only the group with a changed upcoming hour', () => {
  const r = find(file([D, { 'GPV15.1': hours(), GPV2: hours() }]), file([D, { 'GPV15.1': hours({ 14: 'no' }), GPV2: hours() }]));
  assert.deepEqual(r.map(c => c.key), ['kyiv-15.1']);
});
test('ignores hours that have passed, keeps the current hour', () => {
  const a = file([D, { GPV1: hours() }]);
  assert.equal(find(a, file([D, { GPV1: hours({ 9: 'no' }) }])).length, 0);
  assert.equal(find(a, file([D, { GPV1: hours({ 10: 'no' }) }])).length, 1);
});
test('ignores a new day and a day that rolled off', () => {
  const a = [D, { GPV1: hours() }], b = [D + 24 * H, { GPV1: hours({ 3: 'no' }) }];
  assert.equal(find(file(a), file(a, b)).length, 0);
  assert.equal(find(file(a, b), file(b)).length, 0);
});
test('ignores differences when the source switches', () => {
  const a = { source: 'dtek-kem.com.ua', ...file([D, { GPV1: hours() }]) }, b = file([D, { GPV1: hours({ 14: 'no' }) }]);
  assert.equal(find(a, { source: 'yasno.ua', ...b }).length, 0);
  assert.equal(find(a, { source: 'dtek-kem.com.ua', ...b }).length, 1);
});

const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256', privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
const cfg = { container: 'iCloud.test', keyId: 'k', privateKey };
const server = (lookup, log, fail = 0) => async (url, o) => {
  if (fail-- > 0) return { ok: false, status: 503, text: async () => 'busy' };
  const path = new URL(url).pathname, h = o.headers;
  const msg = `${h['X-Apple-CloudKit-Request-ISO8601Date']}:${crypto.createHash('sha256').update(o.body).digest('base64')}:${path}`;
  assert.ok(crypto.verify('sha256', Buffer.from(msg), publicKey, Buffer.from(h['X-Apple-CloudKit-Request-SignatureV1'], 'base64')));
  const body = JSON.parse(o.body);
  log.push(path.split('/').pop());
  const records = path.endsWith('lookup') ? body.records.map(r => lookup[r.recordName] ? { recordName: r.recordName, fields: { hash: { value: lookup[r.recordName] } } } : { recordName: r.recordName, serverErrorCode: 'NOT_FOUND' })
    : body.operations.map(x => x.record);
  return { ok: true, json: async () => ({ records }) };
};
test('announces new hashes only', async () => {
  const log = [];
  assert.equal(await send([{ key: 'a', hash: '1' }, { key: 'b', hash: '2' }, { key: 'c', hash: '3' }], cfg, server({ a: '1', b: 'x' }, log)), 2);
  assert.deepEqual(log, ['lookup', 'modify']);
});
test('does not write when everything was announced, retries a busy server', async () => {
  const log = [];
  assert.equal(await send([{ key: 'a', hash: '1' }], cfg, server({ a: '1' }, log, 1), 0), 0);
  assert.deepEqual(log, ['lookup']);
});
test('fails when CloudKit refuses a record', async () => {
  const refuse = async () => ({ ok: true, json: async () => ({ records: [{ recordName: 'a', serverErrorCode: 'ACCESS_DENIED' }] }) });
  await assert.rejects(send([{ key: 'a', hash: '1' }], cfg, refuse), /refused/);
});
