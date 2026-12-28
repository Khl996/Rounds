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
