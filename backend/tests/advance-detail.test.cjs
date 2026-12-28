const test = require('node:test');
const assert = require('node:assert/strict');
const { CreateViajeSchema, UpdateViajeSchema } = require('../src/modules/viajes/viajes.dto');
const { ViajeNacionalModel, ViajeInternacionalModel } = require('../src/modules/viajes/viajes.model');

test('advance descriptions survive request validation and are stored on both trip models', () => {
  const changes = UpdateViajeSchema.parse({ adelantoDetalle: 'Transferencia para combustible' });
  assert.equal(changes.adelantoDetalle, 'Transferencia para combustible');
  assert.equal(CreateViajeSchema.parse({ origen: 'A', destino: 'B', ...changes }).adelantoDetalle, changes.adelantoDetalle);
  for (const Model of [ViajeNacionalModel, ViajeInternacionalModel]) {
    const trip = new Model({ origen: 'A', destino: 'B', ...changes });
    assert.equal(trip.toObject().adelantoDetalle, changes.adelantoDetalle);
    trip.set(UpdateViajeSchema.parse({ adelantoDetalle: '' }));
    assert.equal(trip.adelantoDetalle, '');
  }
  assert.equal(UpdateViajeSchema.safeParse({ adelantoDetalle: 'x'.repeat(1001) }).success, false);
});

test('Chilean remainder converted to ARS survives validation and trip serialization', () => {
  for (const restoChAr of [10500, 0, -1500.5]) {
    const changes = UpdateViajeSchema.parse({ restoChAr });
    for (const Model of [ViajeNacionalModel, ViajeInternacionalModel]) {
      const trip = new Model({ origen: 'A', destino: 'B', ...changes });
      assert.equal(trip.toObject().restoChAr, restoChAr);
    }
  }
});
