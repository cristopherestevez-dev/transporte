const test = require('node:test');
const assert = require('node:assert/strict');
const { CrearRecorridoSchema, EditarRecorridoSchema } = require('../src/modules/choferes/recorridos.routes');
const { ViajesService } = require('../src/modules/viajes/viajes.service');
const ida = { tipo: 'nacional', id: '111111111111111111111111' };
const vuelta = { tipo: 'internacional', id: '222222222222222222222222' };

test('pairing requires exactly two distinct trips and grouped financial edits reject supplier data', () => {
  assert.equal(CrearRecorridoSchema.safeParse({ ida, vuelta }).success, true);
  assert.equal(CrearRecorridoSchema.safeParse({ ida, vuelta: ida }).success, false);
  const body = { viajes: [{ ...ida, cambios: { montoViajeChoferAr: 1000, viaticoArgentino: 100 } }, { ...vuelta, cambios: { viaticoArgentino: 0 } }] };
  assert.equal(EditarRecorridoSchema.safeParse(body).success, true);
  assert.equal(EditarRecorridoSchema.safeParse({ viajes: [body.viajes[0], body.viajes[0]] }).success, false);
  assert.equal(EditarRecorridoSchema.safeParse({ viajes: [{ ...ida, cambios: { tarifaTotalAr: 999 } }, body.viajes[1]] }).success, false);
});

test('paired trips must be separated before moving to a different month or driver, or deleting', async t => {
  const service = new ViajesService('nacional');
  t.mock.method(service, 'getById', async () => ({ tipoAsignacion: 'chofer', asignadoId: 'driver', recorridoChoferId: 'group', mesPlanilla: '2026-12', fecha_salida: '2026-12-20' }));
  for (const change of [{ mesPlanilla: '2027-01' }, { asignadoId: 'other' }, { tipoAsignacion: 'fletero' }]) {
    await assert.rejects(service.update(ida.id, change), error => error.statusCode === 409);
  }
  await assert.rejects(service.delete(ida.id), error => error.statusCode === 409);
});


test('linking and unlinking require the explicit permission', () => {
  const { recorridosRoutes } = require('../src/modules/choferes/recorridos.routes');
  const router = recorridosRoutes({});
  for (const path of ['/chofer/:choferId/recorridos', '/chofer/:choferId/recorridos/:recorridoId/separar']) {
    const route = router.stack.find(layer => layer.route?.path === path && layer.route.methods.post).route;
    let rejected;
    route.stack[0].handle({ user: { permisos: ['choferes'] } }, {}, error => { rejected = error; });
    assert.equal(rejected.statusCode, 403);
    let allowed = false;
    route.stack[0].handle({ user: { permisos: ['choferes', 'vincular-viajes'] } }, {}, error => { assert.ifError(error); allowed = true; });
    assert.equal(allowed, true);
  }
});


test('custom general operator uses assigned permissions for sheets and linking', () => {
  const { puedeGestionarPlanillas, puedeEditarPlanilla } = require('../src/modules/choferes/planillas.permisos');
  const general = { role: 'operador_general', permisos: ['choferes', 'viajes', 'vincular-viajes'] };
  assert.equal(puedeGestionarPlanillas(general), true);
  assert.equal(puedeEditarPlanilla(general), true);
  assert.equal(puedeGestionarPlanillas({ ...general, permisos: [] }), false);
  assert.equal(puedeEditarPlanilla({ ...general, permisos: [] }), false);
  assert.equal(puedeEditarPlanilla({ role: 'operador_administrativo', permisos: ['facturacion'] }), false);
  assert.equal(puedeGestionarPlanillas({ role: 'operador_administrativo', permisos: ['facturacion'] }), true);
  assert.equal(puedeGestionarPlanillas({ ...general, role: 'chofer' }), false);
  assert.equal(puedeEditarPlanilla({ ...general, role: 'chofer' }), false);
});
