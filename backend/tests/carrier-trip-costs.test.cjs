const test = require('node:test');
const assert = require('node:assert/strict');
const { ViajeNacionalModel, ViajeInternacionalModel } = require('../src/modules/viajes/viajes.model');
const { CreateViajeSchema, UpdateViajeSchema } = require('../src/modules/viajes/viajes.dto');
const { listContext, listFilter } = require('../src/shared/pagination');
const { carrierTripView } = require('../src/modules/viajes/viajes.fletero');

test('received list filtering includes carrier assignments while preserving the emitted list', () => {
  const received = listContext.run({ filters: { direccion_facturacion: 'recibida' } }, () => listFilter(ViajeNacionalModel));
  assert.deepEqual(received.$and[1], { $or: [{ direccion_facturacion: 'recibida' }, { tipoAsignacion: 'fletero' }] });
  const emitted = listContext.run({ filters: { direccion_facturacion: 'emitida' } }, () => listFilter(ViajeNacionalModel));
  assert.ok(emitted.$and[1].$or.some(item => item.direccion_facturacion === 'emitida'));
});

test('carrier amount edits persist independently from provider sale amounts in both trip models', () => {
  const changes = UpdateViajeSchema.parse({ montoFleteroAr: 650000, montoFleteroUsd: 0, tipo_comprobante_fletero: '', numero_comprobante_fletero: '' });
  for (const Model of [ViajeNacionalModel, ViajeInternacionalModel]) {
    const trip = new Model(CreateViajeSchema.parse({ origen: 'A', destino: 'B', tarifaTotalAr: 900000, tipo_comprobante: 'factura_a', numero_comprobante: 'PROV-1', ...changes }));
    const saved = trip.toObject();
    assert.equal(saved.tarifaTotalAr, 900000);
    assert.equal(saved.montoFleteroAr, 650000);
    assert.equal(saved.numero_comprobante, 'PROV-1');
    assert.equal(carrierTripView(saved).tipo_comprobante, '');
  }
  assert.equal(UpdateViajeSchema.safeParse({ montoFleteroAr: -1 }).success, false);
});
