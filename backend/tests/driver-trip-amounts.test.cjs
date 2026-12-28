const test = require('node:test');
const assert = require('node:assert/strict');
const { UpdateViajeSchema } = require('../src/modules/viajes/viajes.dto');
const { ViajeNacionalModel, ViajeInternacionalModel } = require('../src/modules/viajes/viajes.model');

test('driver and supplier trip amounts are independent fields on the same trip document', () => {
  const change = UpdateViajeSchema.parse({ montoViajeChoferAr: 600000, montoViajeChoferUsd: 400 });
  assert.deepEqual(change, { montoViajeChoferAr: 600000, montoViajeChoferUsd: 400 });
  for (const Model of [ViajeNacionalModel, ViajeInternacionalModel]) {
    const trip = new Model({ origen: 'A', destino: 'B', tarifaTotalAr: 1700000, tarifaTotalUsd: 1500 });
    trip.set(change);
    assert.equal(trip.tarifaTotalAr, 1700000);
    assert.equal(trip.tarifaTotalUsd, 1500);
    assert.equal(trip.montoViajeChoferAr, 600000);
    assert.equal(trip.montoViajeChoferUsd, 400);
    trip.set({ tarifaTotalAr: 1900000 });
    assert.equal(trip.montoViajeChoferAr, 600000);
  }
});

test('startup initializes only absent legacy driver amounts and never overwrites independent values', async t => {
  const mongoose = require('mongoose');
  const { separarMontosChofer } = require('../src/modules/viajes/viajes.montos-chofer');
  const collections = Object.fromEntries(['viajesNacionales', 'viajesInternacionales'].map(name => [name, [
    { _id: 'legacy', tipoAsignacion: 'chofer', tarifaTotalAr: 1500000, tarifaTotalUsd: 1000 },
    { _id: 'separated', tipoAsignacion: 'chofer', tarifaTotalAr: 1700000, tarifaTotalUsd: 1200, montoViajeChoferAr: 500000, montoViajeChoferUsd: 200 },
    { _id: 'carrier', tipoAsignacion: 'fletero', tarifaTotalAr: 900000 },
  ]]));
  t.mock.method(mongoose.connection, 'collection', name => ({ updateMany: async (filter, pipeline) => {
    const driverField = Object.keys(filter).find(key => key.startsWith('montoViajeChofer'));
    assert.deepEqual(filter[driverField], { $exists: false });
    const [target, source] = Object.entries(pipeline[0].$set)[0];
    for (const row of collections[name]) if (row.tipoAsignacion === 'chofer' && !(target in row) && typeof row[source.slice(1)] === 'number') row[target] = row[source.slice(1)];
  } }));
  await separarMontosChofer();
  for (const rows of Object.values(collections)) {
    assert.equal(rows[0].montoViajeChoferAr, 1500000);
    assert.equal(rows[0].montoViajeChoferUsd, 1000);
    assert.equal(rows[1].montoViajeChoferAr, 500000);
    assert.equal(rows[2].montoViajeChoferAr, undefined);
    rows[0].tarifaTotalAr = 999;
  }
  await separarMontosChofer();
  for (const rows of Object.values(collections)) assert.equal(rows[0].montoViajeChoferAr, 1500000);
});
