import test from 'node:test';
import assert from 'node:assert/strict';
import { driverJourneys, journeyTotals, editJourneyExpense } from '../src/lib/driver-journeys.mjs';
import { convertDriverRow } from '../src/lib/driver-sheet-calculations.mjs';
import { driverSheetRows } from '../src/lib/driver-sheet-rows.mjs';
const rates = { USD: 1500, CLP: 1.5 };
const ida = convertDriverRow({ id: 'ida', tipoViaje: 'nacional', recorridoChoferId: 'group', recorridoChoferOrden: 'ida', tarifaChoferAr: 100000, tarifaChoferUsd: 0, viaticoArgentino: 10000, peajeAr: 2000, adelantoMonto: 5000, adelantoMoneda: 'ARS' }, rates);
const vuelta = convertDriverRow({ ...ida, id: 'vuelta', recorridoChoferOrden: 'vuelta', tarifaChoferAr: 150000, viaticoArgentino: 20000, peajeAr: 3000, adelantoMonto: 10000 }, rates);

test('a manually linked outward and return journey becomes one row without losing either trip', () => {
  const rows = driverJourneys([vuelta, ida, { ...ida, id: 'single', recorridoChoferId: null }]);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0].legs.map(leg => leg.id), ['ida', 'vuelta']);
  assert.equal(rows[1].legs.length, 1);
});

test('Total Chofer is the sum of both legs and shared deductions are counted once', () => {
  const total = journeyTotals([ida, vuelta]);
  assert.equal(total.totalChofer, 250000);
  assert.equal(total.viaticoArgentino, 30000);
  assert.equal(total.peajeAr, 5000);
  assert.equal(total.adelantoAr, 15000);
  assert.equal(total.subtotal, 225000);
  assert.equal(total.pago, 210000);
  assert.equal(total.pago, ida.pago + vuelta.pago);
});

test('a shared expense edits the total journey once while each trip retains its own tariff', () => {
  const changed = editJourneyExpense([ida, vuelta], 'viaticoArgentino', '40000', rates);
  const total = journeyTotals(changed);
  assert.equal(total.viaticoArgentino, 40000);
  assert.equal(total.totalChofer, 250000);
  assert.equal(total.pago, 200000);
  assert.equal(changed[0].tarifaChoferAr, 100000);
  assert.equal(changed[1].tarifaChoferAr, 150000);
  assert.equal(ida.viaticoArgentino, 10000);
});

test('mixed advance currencies are displayed in ARS and replacing the shared advance does not duplicate it', () => {
  const legs = [ida, convertDriverRow({ ...vuelta, adelantoMonto: 10, adelantoMoneda: 'USD' }, rates)];
  assert.equal(journeyTotals(legs).adelantoMonto, 20000);
  const changed = editJourneyExpense(legs, 'adelantoMonto', '30000', rates);
  assert.equal(journeyTotals(changed).adelantoAr, 30000);
  assert.equal(changed[1].adelantoMonto, 0);
});

test('read-only groups cannot be edited and mapping server trips retains grouping and version', () => {
  const locked = [{ ...ida, soloLectura: true }, vuelta];
  assert.equal(editJourneyExpense(locked, 'peajeAr', '9000', rates), locked);
  const [mapped] = driverSheetRows([{ _id: 'x', recorridoChoferId: 'group', recorridoChoferOrden: 'vuelta', updatedAt: '2026-12-28T00:00:00.000Z', montoViajeChoferAr: 500000, tarifaChoferAr: 50000 }], rates);
  assert.equal(mapped.recorridoChoferId, 'group');
  assert.equal(mapped.recorridoChoferOrden, 'vuelta');
  assert.equal(mapped.updatedAt, '2026-12-28T00:00:00.000Z');
  assert.equal(mapped.tarifaChoferAr, 50000);
});


test('monthly journeys are chronological and numbered once per pair or individual trip', () => {
  const rows = [
    { ...vuelta, fecha: '2026-12-10' },
    { ...ida, id: 'late', recorridoChoferId: null, fecha: '2026-12-28' },
    { ...ida, fecha: '2026-12-03' },
    { ...ida, id: 'early', recorridoChoferId: null, fecha: '2026-12-01' },
  ];
  const groups = driverJourneys(rows);
  assert.deepEqual(groups.map(group => group.numero), [1, 2, 3]);
  assert.deepEqual(groups.map(group => group.legs[0].id), ['early', 'ida', 'late']);
  assert.deepEqual(groups[1].legs.map(leg => leg.id), ['ida', 'vuelta']);
  assert.equal(rows[0].id, 'vuelta');
});
