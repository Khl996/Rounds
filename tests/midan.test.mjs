import test from 'node:test';
import assert from 'node:assert/strict';
import { due, dateKey, outside, shift } from '../src/field/model.ts';
test('Riyadh midnight and year boundary', () => {
  assert.equal(dateKey(new Date('2026-12-31T21:00:00Z')), '2027-01-01');
  assert.equal(shift('2027-01-01', -1), '2026-12-31');
});
test('scheduled tasks respect start and activation', () => {
  const t = { active: true, start: '2026-12-28', frequency: 'أسبوعيًا' };
  assert.ok(!due(t, '2026-12-21'));
  assert.ok(due(t, '2027-01-04'));
  assert.ok(!due({ ...t, active: false }, '2027-01-04'));
  assert.ok(!due({ ...t, frequency: 'مرة واحدة' }, '2027-01-04'));
});
test('short months clamp to last day without drift', () => {
  const t = { active: true, start: '2024-01-31', frequency: 'شهريًا' };
  assert.ok(due(t, '2024-02-29'));
  assert.ok(!due(t, '2024-03-29'));
  assert.ok(due(t, '2024-03-31'));
});
test('readings respect configured bounds including zero', () => {
  const f = { type: 'رقم', min: '0', max: '10' };
  assert.ok(outside(f, '-1'));
  assert.ok(!outside(f, '0'));
  assert.ok(!outside(f, '10'));
  assert.ok(outside(f, '11'));
});
import { reportDay, pendingDates } from '../src/field/model.ts';
test('late completion uses server date in Riyadh, not due date', () => {
  assert.equal(
    reportDay({ day: '2026-01-01', created: { toDate: () => new Date('2026-01-10T21:30:00Z') } }),
    '2026-01-11',
  );
});
test('completed tasks are scoped to the employee and day', () => {
  const t = { id: 't', active: true, start: '2026-01-01', frequency: 'يوميًا' };
  assert.deepEqual(pendingDates(t, '2026-01-03', new Set(['a_t_2026-01-03', 'b_t_2026-01-02']), 'a'), [
    '2026-01-02',
    '2026-01-01',
  ]);
  assert.deepEqual(pendingDates({ ...t, frequency: 'مرة واحدة' }, '2026-11-01', new Set(), 'a'), [
    '2026-01-01',
  ]);
});
import { code } from '../src/field/model.ts';
test('generated WRK and RPT codes match Firestore rule patterns', () => {
  assert.match(code('WRK'), /^WRK-\d{8}-[A-F0-9]{8}$/);
  assert.match(code('RPT'), /^RPT-\d{8}-[A-F0-9]{8}$/);
});

