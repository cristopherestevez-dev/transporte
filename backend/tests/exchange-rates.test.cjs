const test = require('node:test');
const assert = require('node:assert/strict');
const { CotizacionesSchema, empresaPerfilRoutes } = require('../src/modules/usuarios/empresa-perfil.routes');
const { EmpresaOperadora } = require('../src/modules/usuarios/empresas.model');

const invoke = (method, req) => new Promise((resolve, reject) => {
  const route = empresaPerfilRoutes.stack.find(layer => layer.route?.path === '/empresa/cotizaciones' && layer.route.methods[method]).route;
  route.stack.at(-1).handle(req, { json: resolve }, reject);
});

test('rates require positive finite values and reject a client supplied company', () => {
  assert.deepEqual(CotizacionesSchema.parse({ USD: 1500, CLP: 1.5 }), { USD: 1500, CLP: 1.5 });
  for (const USD of [0, -1, Infinity, NaN]) assert.equal(CotizacionesSchema.safeParse({ USD, CLP: 1 }).success, false);
  assert.equal(CotizacionesSchema.safeParse({ USD: 1500, CLP: 1, empresaId: 'other' }).success, false);
});

test('rates are written and read from the authenticated company only', async t => {
  let stored = null;
  t.mock.method(EmpresaOperadora, 'findByIdAndUpdate', (id, update) => {
    assert.equal(id, 'own-company');
    stored = update.$set.cotizaciones;
    return { select: async () => ({ cotizaciones: stored }) };
  });
  t.mock.method(EmpresaOperadora, 'findById', id => {
    assert.equal(id, 'own-company');
    return { select: async () => ({ cotizaciones: stored }) };
  });
  const req = { user: { empresaId: 'own-company' }, body: { USD: 1500, CLP: 1.5 } };
  assert.deepEqual((await invoke('get', req)).data, { USD: null, CLP: null });
  await invoke('patch', req);
  assert.deepEqual((await invoke('get', req)).data, req.body);
  await assert.rejects(invoke('patch', { user: {}, body: req.body }), error => error.statusCode === 403);
});
