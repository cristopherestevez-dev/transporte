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


test('advance date and payment method are validated and retained by both trip models and grouped edits', () => {
  const { EditarRecorridoSchema } = require('../src/modules/choferes/recorridos.routes');
  const fields = { adelantoFecha: '2026-12-23', adelantoMedioPago: 'mercado_pago' };
  assert.deepEqual(UpdateViajeSchema.parse(fields), fields);
  const grouped = EditarRecorridoSchema.parse({ viajes: [
    { tipo: 'nacional', id: '111111111111111111111111', cambios: fields },
    { tipo: 'internacional', id: '222222222222222222222222', cambios: {} },
  ] });
  assert.deepEqual(grouped.viajes[0].cambios, fields);
  for (const Model of [ViajeNacionalModel, ViajeInternacionalModel]) {
    const trip = new Model({ origen: 'A', destino: 'B', ...CreateViajeSchema.parse({ origen: 'A', destino: 'B', ...fields }) });
    assert.equal(trip.toObject().adelantoFecha, fields.adelantoFecha);
    assert.equal(trip.toObject().adelantoMedioPago, fields.adelantoMedioPago);
  }
  assert.equal(UpdateViajeSchema.safeParse({ adelantoFecha: '2026-02-30' }).success, false);
  assert.equal(UpdateViajeSchema.safeParse({ adelantoMedioPago: 'transferencia' }).success, false);
  assert.equal(UpdateViajeSchema.safeParse({ adelantoFecha: '', adelantoMedioPago: '' }).success, true);
});


test('additional advance rows persist on the original trip and survive grouped validation', () => {
  const { EditarRecorridoSchema } = require('../src/modules/choferes/recorridos.routes');
  const extra = { id: 'row-1', adelantoFecha: '2026-12-23', adelantoMonto: 100, adelantoMoneda: 'ARS', adelantoDetalle: 'Extra', adelantoMedioPago: 'efectivo', adelantoAr: 100 };
  const changes = UpdateViajeSchema.parse({ adelantosAdicionales: [extra] });
  for (const Model of [ViajeNacionalModel, ViajeInternacionalModel]) assert.deepEqual(new Model({ origen: 'A', destino: 'B', ...changes }).toObject().adelantosAdicionales, [extra]);
  const group = { viajes: [{ tipo: 'nacional', id: '111111111111111111111111', cambios: changes }, { tipo: 'internacional', id: '222222222222222222222222', cambios: {} }] };
  assert.equal(EditarRecorridoSchema.parse(group).viajes[0].cambios.adelantosAdicionales.length, 1);
  assert.equal(UpdateViajeSchema.safeParse({ adelantosAdicionales: [extra, extra] }).success, false);
  assert.equal(UpdateViajeSchema.safeParse({ adelantosAdicionales: [{ ...extra, adelantoMonto: -1 }] }).success, false);
});
