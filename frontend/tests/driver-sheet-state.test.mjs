import test from 'node:test';
import assert from 'node:assert/strict';
import { sheetChanges, reconcileSheetRows } from '../src/lib/driver-sheet-state.mjs';

const original = { id: 'trip', tipoViaje: 'nacional', montoViajeChoferAr: 1500000, tarifaChoferUsd: 125, viaticoArgentino: 50000, peajeAr: 10000 };

test('profile rerenders preserve edited tariffs and allowances instead of restoring old server values', () => {
  const draft = { ...original, montoViajeChoferAr: 1600000, viaticoArgentino: 80000 };
  assert.deepEqual(reconcileSheetRows([draft], [{ ...original }], [original]), [draft]);
});

test('server refresh keeps unsaved edits while updating untouched fields', () => {
  const draft = { ...original, viaticoArgentino: 80000 };
  const incoming = { ...original, montoViajeChoferAr: 1700000, proveedor: 'Proveedor actualizado' };
  assert.deepEqual(reconcileSheetRows([draft], [incoming], [original]), [{ ...incoming, viaticoArgentino: 80000 }]);
  assert.deepEqual(sheetChanges(draft, original), { viaticoArgentino: 80000 });
});

test('saving does not submit untouched rows or replace existing amounts with default zeros', () => {
  assert.deepEqual(sheetChanges(original, original), {});
  assert.deepEqual(sheetChanges({ ...original, peajeAr: 0 }, original), { peajeAr: 0 });
  assert.deepEqual(sheetChanges({ ...original, soloLectura: true, peajeAr: 0 }, original), {});
});

test('national and international trips with equal IDs never share draft values', () => {
  const international = { ...original, tipoViaje: 'internacional', tarifaChoferUsd: 300 };
  const drafts = [{ ...original, tarifaChoferUsd: 200 }, international];
  assert.deepEqual(reconcileSheetRows(drafts, [original, international], [original, international]), drafts);
});

test('a successful save becomes the baseline so future updates cannot restore stale values', () => {
  const saved = { ...original, viaticoArgentino: 80000 };
  assert.deepEqual(sheetChanges(saved, saved), {});
  assert.deepEqual(reconcileSheetRows([saved], [{ ...saved, peajeAr: 15000 }], [saved]), [{ ...saved, peajeAr: 15000 }]);
});

test('permission changes discard editable drafts for rows that are now read-only', () => {
  const incoming = { ...original, soloLectura: true };
  assert.deepEqual(reconcileSheetRows([{ ...original, viaticoArgentino: 80000 }], [incoming], [original]), [incoming]);
});


test('advance detail is saved and preserved on refresh without changing monetary values', () => {
  const baseline = { ...original, adelantoDetalle: '' };
  const draft = { ...baseline, adelantoDetalle: 'Transferencia para combustible y peajes' };
  assert.deepEqual(sheetChanges(draft, baseline), { adelantoDetalle: draft.adelantoDetalle });
  assert.deepEqual(reconcileSheetRows([draft], [baseline], [baseline]), [draft]);
  assert.deepEqual(sheetChanges({ ...draft, adelantoDetalle: '' }, draft), { adelantoDetalle: '' });
});

test('saving driver trip amounts never writes supplier trip amounts', () => {
  const baseline = { ...original, tarifaTotalAr: 1700000, tarifaTotalUsd: 1500, montoViajeChoferAr: 500000, montoViajeChoferUsd: 300 };
  const edited = { ...baseline, montoViajeChoferAr: 600000, montoViajeChoferUsd: 400, tarifaTotalAr: 999, tarifaTotalUsd: 999 };
  assert.deepEqual(sheetChanges(edited, baseline), { montoViajeChoferAr: 600000, montoViajeChoferUsd: 400 });
  const incoming = { ...baseline, tarifaTotalAr: 1900000, tarifaTotalUsd: 1800 };
  const [merged] = reconcileSheetRows([edited], [incoming], [baseline]);
  assert.equal(merged.montoViajeChoferAr, 600000);
  assert.equal(merged.tarifaTotalAr, 1900000);
});


test('advance dates and payment methods survive refresh and are submitted with the sheet', async () => {
  const { driverSheetRows } = await import('../src/lib/driver-sheet-rows.mjs');
  const source = { _id: 'trip', origen: 'A', destino: 'B', adelantoFecha: '2026-12-23', adelantoMedioPago: 'mercado_pago', adelantoMonto: 100, adelantoMoneda: 'ARS' };
  const [row] = driverSheetRows([source], { USD: 1000, CLP: 1 });
  assert.equal(row.adelantoFecha, source.adelantoFecha);
  assert.equal(row.adelantoMedioPago, source.adelantoMedioPago);
  const draft = { ...row, adelantoFecha: '2026-12-24', adelantoMedioPago: 'efectivo' };
  assert.deepEqual(sheetChanges(draft, row), { adelantoFecha: '2026-12-24', adelantoMedioPago: 'efectivo' });
  assert.deepEqual(reconcileSheetRows([draft], [row], [row]), [draft]);
});
