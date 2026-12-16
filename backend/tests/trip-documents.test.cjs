const test = require('node:test');
const assert = require('node:assert/strict');
const { DocumentoViaje, documentosViajeRoutes } = require('../src/modules/viajes/viajes.documentos');
const { ViajeNacionalModel } = require('../src/modules/viajes/viajes.model');
const { tenantContext } = require('../src/shared/tenant');
const id = '111111111111111111111111', documentId = '222222222222222222222222';
const bytes = Buffer.from('%PDF-1.4\nDocumento del viaje');
const path = '/viajes/nacionales/:id/documentos';
function invoke(method, body, download = false, endpoint = path) {
  const layer = documentosViajeRoutes.stack.find(layer => layer.route?.path === endpoint + (download ? '/:documentId' : '') && layer.route.methods[method]);
  return tenantContext.run({ empresaId: 'operator' }, () => new Promise((resolve, reject) => {
    const res = { status: () => res, json: resolve, set() {}, send: resolve };
    layer.route.stack[0].handle({ params: { id, documentId }, body }, res, reject);
  }));
}

test('trip documentation supports multiple files without replacing receipts and never trusts client ownership fields', async t => {
  t.mock.method(ViajeNacionalModel, 'findById', value => { assert.equal(value, id); return { select: async () => ({ _id: id }) }; });
  const created = [];
  t.mock.method(DocumentoViaje, 'create', async doc => {
    assert.equal(doc.empresaId, 'operator');
    assert.equal(doc.viajeId, id);
    assert.equal(doc.scope, 'nacionales');
    assert.deepEqual(doc.data, bytes);
    created.push(doc);
    return { ...doc, _id: documentId };
  });
  for (const name of ['remito.pdf', 'carta-de-porte.pdf']) {
    const result = await invoke('post', { nombre: name, tipo: 'application/pdf', contenido: bytes.toString('base64'), empresaId: 'foreign', viajeId: 'foreign' });
    assert.equal(result.data.nombre, name);
    assert.equal(result.data.data, undefined);
  }
  assert.equal(created.length, 2);
});

test('legacy international invoices accept documents without a trip and enforce parent ownership', async t => {
  const { CobranzaInternacionalModel } = require('../src/modules/facturacion/facturacion.model');
  const endpoint = '/cobranzas/internacionales/:id/documentos';
  t.mock.method(CobranzaInternacionalModel, 'findById', () => ({ select: async () => ({ _id: id }) }));
  t.mock.method(DocumentoViaje, 'create', async doc => {
    assert.deepEqual({ empresaId: doc.empresaId, facturaId: doc.facturaId, billingKind: doc.billingKind, scope: doc.scope, viajeId: doc.viajeId }, { empresaId: 'operator', facturaId: id, billingKind: 'cobranzas', scope: 'internacionales', viajeId: undefined });
    assert.deepEqual(doc.data, bytes);
    return { ...doc, _id: documentId };
  });
  await invoke('post', { nombre: 'crt.pdf', tipo: 'application/pdf', contenido: bytes.toString('base64'), facturaId: 'foreign', viajeId: 'foreign' }, false, endpoint);
  t.mock.method(DocumentoViaje, 'findOne', filter => {
    assert.deepEqual(filter, { empresaId: 'operator', facturaId: id, billingKind: 'cobranzas', scope: 'internacionales', _id: documentId });
    return { select: async () => ({ data: bytes, tipo: 'application/pdf' }) };
  });
  assert.deepEqual(await invoke('get', null, true, endpoint), bytes);
  t.mock.method(CobranzaInternacionalModel, 'findById', () => ({ select: async () => null }));
  await assert.rejects(invoke('get', null, false, endpoint), error => error.statusCode === 404);
});

test('document download checks both trip access and document ownership', async t => {
  t.mock.method(ViajeNacionalModel, 'findById', () => ({ select: async () => ({ _id: id }) }));
  t.mock.method(DocumentoViaje, 'findOne', filter => {
    assert.deepEqual(filter, { empresaId: 'operator', viajeId: id, scope: 'nacionales', _id: documentId });
    return { select: async () => null };
  });
  await assert.rejects(invoke('get', null, true), error => error.statusCode === 404);
  t.mock.method(ViajeNacionalModel, 'findById', () => ({ select: async () => null }));
  await assert.rejects(invoke('get'), error => error.statusCode === 404);
});
