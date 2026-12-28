import test from 'node:test';
import assert from 'node:assert/strict';
import { convertDriverRow, editDriverRow } from '../src/lib/driver-sheet-calculations.mjs';
import { sheetChanges } from '../src/lib/driver-sheet-state.mjs';

const row = { id: 'trip', tarifaChoferUsd: 100, tarifaChoferUsdAr: 110000, tarifaChoferAr: 0, montoViajeChoferUsd: 1000, tarifaChoferPorcentaje: 10, adelantoMoneda: 'ARS' };
const rates = { USD: 1500, CLP: 1.5 };

test('opening an editable sheet replaces stale USD conversions using the saved company rate', () => {
  const converted = convertDriverRow(row, rates);
  assert.equal(converted.tarifaChoferUsdAr, 150000);
  assert.equal(converted.totalChofer, 150000);
  assert.equal(sheetChanges(converted, row).tarifaChoferUsdAr, 150000);
});

test('editing driver USD directly multiplies the new amount by the rate', () => {
  const updated = editDriverRow(row, 'tarifaChoferUsd', '125.50', rates);
  assert.equal(updated.tarifaChoferUsdAr, 188250);
  assert.equal(updated.pago, 188250);
});

test('total USD and percentage changes update both USD and ARS driver amounts', () => {
  assert.equal(editDriverRow(row, 'montoViajeChoferUsd', '2000', rates).tarifaChoferUsdAr, 300000);
  assert.equal(editDriverRow(row, 'tarifaChoferPorcentaje', '20', rates).tarifaChoferUsdAr, 300000);
  assert.equal(editDriverRow(row, 'tarifaChoferUsd', '0', rates).tarifaChoferUsdAr, 0);
});

test('new rates update advances, Chilean allowances and final totals consistently', () => {
  const converted = convertDriverRow({ ...row, viaticoChileno: 10000, peajeCh: 2000, devolCh: 1000, adelantoMonto: 10, adelantoMoneda: 'USD', estadiaCh: 200 }, rates);
  assert.equal(converted.restoCh, 7000);
  assert.equal(converted.adelantoAr, 15000);
  assert.equal(converted.totalChofer, 150300);
  assert.equal(converted.subtotal, 139800);
  assert.equal(converted.pago, 124800);
});

test('historical and read-only values do not change and missing rates have no invented fallback', () => {
  const historical = { ...row, soloLectura: true };
  assert.equal(convertDriverRow(historical, rates), historical);
  assert.equal(convertDriverRow(row, null), row);
  assert.equal(editDriverRow(row, 'tarifaChoferUsdAr', '999', rates), row);
});


test('Chilean remainder is converted to ARS and included once in the final balance', () => {
  const converted = convertDriverRow({ ...row, viaticoChileno: 10000, peajeCh: 2000, devolCh: 1000 }, rates);
  assert.equal(converted.restoCh, 7000);
  assert.equal(converted.restoChAr, 10500);
  assert.equal(converted.subtotal, converted.totalChofer - 10500);
  const changed = editDriverRow(converted, 'peajeCh', '3000', rates);
  assert.equal(changed.restoChAr, 9000);
  assert.equal(sheetChanges(changed, converted).restoChAr, 9000);
  assert.equal(convertDriverRow(changed, { ...rates, CLP: 2 }).restoChAr, 12000);
  assert.equal(editDriverRow(changed, 'restoChAr', '999', rates), changed);
});
