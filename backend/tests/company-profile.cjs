const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EmpresaOperadora } = require('../src/modules/usuarios/empresas.model');
const { EmpresaPerfilSchema, empresaPerfilRoutes } = require('../src/modules/usuarios/empresa-perfil.routes');

test('company profile validates real dates, preserves PAUT leading zeros and rejects foreign company IDs', () => {
  const data = EmpresaPerfilSchema.parse({ cuit: '23-30972392-9', numero_paut: '00123', vencimiento_permiso: '2027-12-31' });
  assert.equal(data.numero_paut, '00123');
  assert.equal(EmpresaPerfilSchema.safeParse({ vencimiento_permiso: '2027-02-30' }).success, false);
  assert.equal(EmpresaPerfilSchema.safeParse({ empresaId: 'foreign-company' }).success, false);
  assert.equal(EmpresaPerfilSchema.safeParse({ activo: false }).success, false);
  assert.equal(EmpresaPerfilSchema.safeParse({}).success, false);
  assert.equal(EmpresaPerfilSchema.safeParse({ numero_paut: '', vencimiento_permiso: '' }).success, true);
  assert.equal(EmpresaPerfilSchema.safeParse({ logo: 'existing-logo-update' }).success, true);
});

function invoke(method, request) {
  const route = empresaPerfilRoutes.stack.find(layer => layer.route?.path === '/empresa/perfil' && layer.route.methods[method]).route;
  const handler = route.stack.at(-1).handle;
  return new Promise((resolve, reject) => handler(request, { json: resolve }, reject));
}

test('profile reads and updates target only the authenticated company and retain its logo when editing details', async () => {
  const originalFind = EmpresaOperadora.findById;
  const originalUpdate = EmpresaOperadora.findByIdAndUpdate;
  try {
    const company = { nombre: 'Mi empresa', cuit: '123', numero_paut: '00123', logo: 'existing-logo' };
    EmpresaOperadora.findById = id => {
      assert.equal(id, 'own-company');
      return { select: fields => { assert.ok(fields.includes('domicilio')); return Promise.resolve(company); } };
    };
    EmpresaOperadora.findByIdAndUpdate = (id, update) => {
      assert.equal(id, 'own-company');
      assert.deepEqual(update, { $set: { numero_paut: '00456' } });
      return { select: () => Promise.resolve({ ...company, ...update.$set }) };
    };
    const request = { user: { empresaId: 'own-company' }, query: { empresaId: 'foreign-company' } };
    assert.equal((await invoke('get', request)).data.logo, 'existing-logo');
    const result = await invoke('patch', { ...request, body: { numero_paut: '00456' } });
    assert.equal(result.data.numero_paut, '00456');
    assert.equal(result.data.logo, 'existing-logo');
    await assert.rejects(invoke('get', { user: {} }), error => error.statusCode === 403);
  } finally {
    EmpresaOperadora.findById = originalFind;
    EmpresaOperadora.findByIdAndUpdate = originalUpdate;
  }
});
