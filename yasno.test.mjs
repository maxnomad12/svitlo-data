import test from 'node:test';
import assert from 'node:assert/strict';
import { convert, toHours } from './yasno.mjs';

const slot = (start, end, type) => ({ start, end, type });
const day = (status, slots, date = '2026-12-30T00:00:00+02:00') => ({ status, slots, date });
const full = [slot(0, 90, 'NotPlanned'), slot(90, 210, 'Definite'), slot(210, 1440, 'NotPlanned')];

test('half-hours become DTEK hour codes', () => {
  assert.deepEqual(toHours(full).slice(0, 5), ['yes', 'second', 'no', 'first', 'yes']);
});
test('unknown types, gaps and odd times are refused', () => {
  assert.throws(() => toHours([slot(0, 1440, 'Mystery')]));
  assert.throws(() => toHours([slot(0, 600, 'Definite')]));
  assert.throws(() => toHours([slot(0, 24, 'Definite')]));
});
test('a schedule uses DTEK day and group keys', () => {
  const r = convert({ '15.1': { today: day('ScheduleApplies', full), tomorrow: day('WaitingForSchedule', []), updatedOn: '2026-12-30T05:57:57+00:00' } });
  assert.equal(r.days.length, 1);
  assert.equal(r.days[0].date, Date.UTC(2026, 11, 29, 22) / 1000);
  assert.deepEqual(Object.keys(r.days[0].groups), ['GPV15.1']);
  assert.equal(r.updated, '30.12.2026 07:57');
  assert.equal(r.notice, null);
});
test('emergency shutdowns keep the old days and set the notice', () => {
  const previous = { days: [{ date: 1, groups: {} }] };
  const r = convert({ 1.1: { today: day('EmergencyShutdowns', []), updatedOn: '' } }, previous);
  assert.equal(r.days, previous.days);
  assert.match(r.notice, /екстрені відключення/);
});
test('no schedule and no emergency gives nothing', () => {
  assert.equal(convert({ 1.1: { today: day('WaitingForSchedule', []), updatedOn: '' } }), null);
});
