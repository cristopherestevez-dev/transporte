import test from 'node:test';
import assert from 'node:assert/strict';
import { addAdvance, changeAdvance, advanceRows, removeAdvance } from '../src/lib/driver-advances.mjs';
import { convertDriverRow } from '../src/lib/driver-sheet-calculations.mjs';
import { sheetChanges, reconcileSheetRows } from '../src/lib/driver-sheet-state.mjs';
const rates = { USD: 1000, CLP: 1 };
const original = convertDriverRow({ id: 'trip', tipoViaje: 'nacional', tarifaChoferAr: 100000, adelantoMonto: 10000, adelantoMoneda: 'ARS' }, rates);

test('plus creates additional advance rows without creating trips or changing existing advances', () => {
  const rows = addAdvance(addAdvance([original], 'first', rates), 'second', rates);
  assert.equal(rows.length, 1);
  assert.equal(advanceRows(rows).length, 3);
  assert.equal(rows[0].adelantoMonto, 10000);
  assert.equal(rows[0].pago, 90000);
  assert.equal(original.adelantosAdicionales, undefined);
  assert.equal(sheetChanges(rows[0], original).adelantosAdicionales.length, 2);
});

test('additional advance edits convert currencies, deduct once and survive refresh and serialization', () => {
  let rows = addAdvance([original], 'extra', rates);
  const key = advanceRows(rows)[1].advanceKey;
  for (const [field, value] of Object.entries({ adelantoMonto: '25', adelantoMoneda: 'USD', adelantoFecha: '2026-12-23', adelantoMedioPago: 'mercado_pago', adelantoDetalle: 'Adelanto extra' })) rows = changeAdvance(rows, key, field, value, rates);
  assert.equal(rows[0].adelantoAr, 35000);
  assert.equal(rows[0].pago, 65000);
  assert.deepEqual(advanceRows(rows).map(row => row.adelantoAr), [10000, 25000]);
  const restored = reconcileSheetRows(rows, [original], [original]);
  assert.equal(restored[0].adelantosAdicionales[0].adelantoFecha, '2026-12-23');
  const saved = JSON.parse(JSON.stringify(rows[0]));
  assert.deepEqual(sheetChanges(saved, rows[0]), {});
  assert.equal(advanceRows([saved])[1].adelantoMedioPago, 'mercado_pago');
});

test('additional advance rows cannot be added to or edited on read-only trips', () => {
  const rows = [{ ...original, soloLectura: true }];
  assert.equal(addAdvance(rows, 'extra', rates), rows);
  assert.equal(changeAdvance(rows, 'nacional:trip:advance:extra', 'adelantoMonto', 20, rates)[0], rows[0]);
});


test('removing a selected extra row updates the total and saving removes it from the trip array', () => {
  let rows = addAdvance([original], 'extra', rates);
  const key = advanceRows(rows)[1].advanceKey;
  rows = changeAdvance(rows, key, 'adelantoMonto', '5000', rates);
  const before = rows[0];
  rows = removeAdvance(rows, key, rates);
  assert.equal(rows[0].pago, 90000);
  assert.equal(rows[0].adelantoAr, 10000);
  assert.equal(advanceRows(rows).length, 1);
  assert.deepEqual(sheetChanges(rows[0], before).adelantosAdicionales, []);
  assert.equal(rows[0].id, original.id);
});

test('removing a legacy advance hides its row, clears its fields and preserves the trip and extra rows', () => {
  let rows = addAdvance([original], 'extra', rates);
  rows = changeAdvance(rows, advanceRows(rows)[1].advanceKey, 'adelantoMonto', 5000, rates);
  rows = removeAdvance(rows, 'nacional:trip', rates);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].pago, 95000);
  assert.equal(rows[0].adelantoMonto, 0);
  assert.equal(advanceRows(rows).length, 1);
  assert.equal(advanceRows(rows)[0].id, 'extra');
  assert.equal(sheetChanges(rows[0], original).adelantoEliminado, true);
  const locked = [{ ...rows[0], soloLectura: true }];
  assert.equal(removeAdvance(locked, advanceRows(locked)[0].advanceKey, rates)[0], locked[0]);
});


test('advances leave trip subtotals unchanged and reduce only the final monthly net', async () => {
  const { journeyTotals } = await import('../src/lib/driver-journeys.mjs');
  const other = convertDriverRow({ ...original, id: 'other', tarifaChoferAr: 200000, adelantoMonto: 0 }, rates);
  const before = journeyTotals([original, other]);
  let rows = addAdvance([original, other], 'monthly-extra', rates);
  rows = changeAdvance(rows, advanceRows(rows)[1].advanceKey, 'adelantoMonto', 50000, rates);
  const after = journeyTotals(rows);
  assert.deepEqual(rows.map(row => row.subtotal), [100000, 200000]);
  assert.equal(after.subtotal, before.subtotal);
  assert.equal(after.subtotal, 300000);
  assert.equal(after.adelantoAr, 60000);
  assert.equal(after.pago, after.subtotal - after.adelantoAr);
  assert.equal(after.pago, 240000);
});
