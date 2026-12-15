const test = require('node:test');
const assert = require('node:assert/strict');
const { ViajesService } = require('../src/modules/viajes/viajes.service');
const { viajesNacionalesRepository } = require('../src/modules/viajes/viajes.repository');
const { Planilla, mesActual } = require('../src/modules/choferes/planillas.routes');
const { tenantContext } = require('../src/shared/tenant');

test('historical trips default to their departure month and respect an explicitly selected month', async t => {
  const service = new ViajesService('nacional');
  t.mock.method(service, 'vehicleAssignment', async () => ({}));
  t.mock.method(viajesNacionalesRepository, 'create', async data => data);
  const base = { origen: 'Mendoza', destino: 'Buenos Aires', fecha_salida: '2023-04-15' };
  assert.equal((await service.create(base)).mesPlanilla, '2023-04');
  assert.equal((await service.create({ ...base, mesPlanilla: '2022-12' })).mesPlanilla, '2022-12');
  assert.equal((await service.create({ ...base, fecha_salida: undefined })).mesPlanilla, mesActual());
});

test('closed historical driver sheets remain protected when creating or moving a trip', async t => {
  const service = new ViajesService('nacional');
  const previous = { _id: 'trip', tipoAsignacion: 'chofer', asignadoId: 'driver', mesPlanilla: '2023-05', fecha_salida: '2023-05-12' };
  t.mock.method(service, 'getById', async () => previous);
  t.mock.method(Planilla, 'exists', async criteria => { assert.equal(criteria.mes, '2023-04'); return { _id: 'closed' }; });
  await tenantContext.run({ empresaId: 'company' }, async () => {
    await assert.rejects(service.create({ tipoAsignacion: 'chofer', asignadoId: 'driver', fecha_salida: '2023-04-15' }), error => error.statusCode === 409);
    await assert.rejects(service.update('trip', { mesPlanilla: '2023-04' }), error => error.statusCode === 409);
  });
});
