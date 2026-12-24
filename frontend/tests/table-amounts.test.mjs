import test from 'node:test';
import assert from 'node:assert/strict';
import { formatTableAmount, unbilledTripAmounts } from '../src/lib/table-amounts.mjs';

test('saved numeric amounts and edited numeric strings have identical table formatting', () => {
  for (const currency of ['ARS', 'USD', 'CLP', undefined]) {
    assert.equal(formatTableAmount(1600000, currency), formatTableAmount('1600000', currency));
    assert.ok(formatTableAmount(1600000, currency).endsWith('1.600.000,00'));
  }
  assert.equal(formatTableAmount(null, 'ARS'), '—');
  assert.equal(formatTableAmount('', 'ARS'), '—');
});

test('an unbilled trip with an edited tariff displays the full pending amount and zero paid', () => {
  assert.deepEqual(unbilledTripAmounts({ tarifaTotalAr: '1600000' }), [
    { currency: 'ARS', total: 1600000, paid: 0, pending: 1600000 },
  ]);
  assert.deepEqual(unbilledTripAmounts({ tarifaTotalAr: 1600000 }), unbilledTripAmounts({ tarifaTotalAr: '1600000' }));
});

test('trip balances keep currencies separate and distinguish missing amounts from zero', () => {
  assert.deepEqual(unbilledTripAmounts({}), []);
  assert.deepEqual(unbilledTripAmounts({ tarifaTotalAr: '', tarifaTotalUsd: null }), []);
  assert.deepEqual(unbilledTripAmounts({ tarifaTotalAr: 0, tarifaTotalUsd: 150.25 }), [
    { currency: 'ARS', total: 0, paid: 0, pending: 0 },
    { currency: 'USD', total: 150.25, paid: 0, pending: 150.25 },
  ]);
});
