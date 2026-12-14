import test from 'node:test';
import assert from 'node:assert/strict';
import { idViaje } from '../src/lib/idViaje.js';

test('trip IDs use the persisted code and retain a fallback for historical snapshots', () => {
  assert.equal(idViaje(999, 'nacional', 'N123'), 'N123');
  assert.equal(idViaje(undefined, 'internacional', 'I456'), 'I456');
  assert.equal(idViaje(123, 'nacional'), 'N123');
  assert.equal(idViaje(456, 'internacional'), 'I456');
  assert.equal(idViaje(undefined, 'nacional'), '—');
});
