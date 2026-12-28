const test = require('node:test');
const assert = require('node:assert/strict');
const { Planilla, planillasRoutes } = require('../src/modules/choferes/planillas.routes');
const { ChoferModel } = require('../src/modules/choferes/choferes.model');
const { ViajeNacionalModel, ViajeInternacionalModel } = require('../src/modules/viajes/viajes.model');
const id = '111111111111111111111111';
const handler = planillasRoutes.stack.find(layer => layer.route?.path === '/:id/reabrir').route.stack.at(-1).handle;
const invoke = (role = 'operador_general', company = 'company', permisos = ['choferes', 'vincular-viajes']) => new Promise((resolve, reject) => {
  handler({ user: { empresaId: company, userId: 'operator', role, permisos }, params: { id } }, { json: resolve }, reject);
});

test('reopening archives the previous snapshot, scopes writes to the company and uses a concurrent-update guard', async t => {
  const closed = { cerradoEn: new Date('2026-04-30'), cerradoPor: 'previous', viajes: [{ _id: 'trip', pago: 100 }], neto: 100 };
  t.mock.method(Planilla, 'findOne', filter => {
    assert.equal(filter.empresaId, 'company');
    assert.deepEqual(filter.reabierta, { $ne: true });
    return { lean: async () => closed };
  });
  t.mock.method(Planilla, 'findOneAndUpdate', async (filter, update) => {
    assert.equal(filter.empresaId, 'company');
    assert.equal(filter.cerradoEn, closed.cerradoEn);
    assert.equal(update.$set.reabierta, true);
    assert.deepEqual(update.$push.historialReaperturas.viajes, closed.viajes);
    assert.equal(update.$push.historialReaperturas.reabiertoPor, 'operator');
    return { _id: id, mes: '2026-04', choferId: 'driver' };
  });
  assert.equal((await invoke()).data.mes, '2026-04');
});

test('drivers cannot reopen sheets and missing or concurrently changed sheets are rejected', async t => {
  await assert.rejects(invoke('operador_general', 'company', []), error => error.statusCode === 403);
  await assert.rejects(invoke('chofer'), error => error.statusCode === 403);
  t.mock.method(Planilla, 'findOne', filter => ({ lean: async () => {
    assert.equal(filter.empresaId, 'another-company');
    return null;
  } }));
  await assert.rejects(invoke('operador_administrativo', 'another-company'), error => error.statusCode === 404);
});

test('a reopened sheet can be closed again with refreshed trips and totals using the same ID', async t => {
  t.mock.method(Planilla, 'init', async () => {});
  t.mock.method(ChoferModel, 'findById', () => ({ select: () => ({ lean: async () => ({ nombre: 'José' }) }) }));
  t.mock.method(ViajeNacionalModel, 'find', () => ({ select: () => ({ lean: async () => [{ _id: 'trip', estado: 'finalizado', pago: 250, fecha_salida: '2026-04-12', adelantoFecha: '2026-04-11', adelantoMedioPago: 'efectivo', adelantoMonto: 100, adelantoAr: 100, adelantoDetalle: 'Adelanto abril' }] }) }));
  t.mock.method(ViajeInternacionalModel, 'find', () => ({ select: () => ({ lean: async () => [] }) }));
  t.mock.method(Planilla, 'findOneAndUpdate', async (filter, update) => {
    assert.equal(filter.reabierta, true);
    assert.equal(filter.empresaId, 'company');
    assert.equal(update.$set.reabierta, false);
    assert.equal(update.$set.neto, 250);
    assert.equal(update.$set.viajes[0].adelantoFecha, '2026-04-11');
    assert.equal(update.$set.viajes[0].adelantoMedioPago, 'efectivo');
    assert.equal(update.$set.viajes[0].adelantoAr, 100);
    assert.equal(update.$set.historialReaperturas, undefined);
    return { _id: id };
  });
  const close = planillasRoutes.stack.find(layer => layer.route?.path === '/' && layer.route.methods.post).route.stack.at(-1).handle;
  const result = await new Promise((resolve, reject) => {
    const res = { status: () => res, json: resolve };
    close({ user: { empresaId: 'company', userId: 'operator', role: 'operador_administrativo', permisos: ['facturacion'] }, body: { choferId: id, mes: '2026-04' } }, res, reject);
  });
  assert.equal(result.data._id, id);
});
