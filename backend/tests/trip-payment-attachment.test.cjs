const test = require('node:test');
const assert = require('node:assert/strict');
const { archivosRoutes } = require('../src/modules/facturacion/facturacion.archivos');
const { ViajeNacionalModel } = require('../src/modules/viajes/viajes.model');
const id = '111111111111111111111111';
const path = '/viajes/nacionales/:id/comprobante';
const handler = method => archivosRoutes.stack.find(layer => layer.route?.path === path && layer.route.methods[method]).route.stack[0].handle;
const invoke = (method, body, tripId = id) => new Promise((resolve, reject) => {
  const res = { json: resolve, set: headers => { res.headers = headers; }, send: bytes => resolve({ bytes, headers: res.headers }) };
  handler(method)({ params: { id: tripId }, body }, res, reject);
});

test('unbilled trips accept payment receipts and download the original bytes without an invoice record', async t => {
  const bytes = Buffer.from('%PDF-1.4\nComprobante de transferencia');
  let stored;
  t.mock.method(ViajeNacionalModel, 'findOneAndUpdate', (filter, update) => {
    assert.deepEqual(filter, { _id: id });
    stored = update.$set.archivoPago;
    return { select: async () => ({ _id: id }) };
  });
  const uploaded = await invoke('post', { nombre: 'transferencia.pdf', tipo: 'application/pdf', contenido: bytes.toString('base64') });
  assert.equal(uploaded.data.nombre, 'transferencia.pdf');
  assert.equal(uploaded.data.data, undefined);
  t.mock.method(ViajeNacionalModel, 'findById', value => {
    assert.equal(value, id);
    return { select: async fields => { assert.equal(fields, '+archivoPago.data'); return { archivoPago: stored }; } };
  });
  const downloaded = await invoke('get');
  assert.deepEqual(downloaded.bytes, bytes);
  assert.equal(downloaded.headers['Cache-Control'], 'private, no-store');
  assert.equal(downloaded.headers['Content-Disposition'], `inline; filename="transferencia.pdf"; filename*=UTF-8''transferencia.pdf`);
});

test('invalid files, invalid trip IDs and unavailable trips are rejected', async t => {
  await assert.rejects(invoke('post', {}, 'invalid'), error => error.statusCode === 400);
  await assert.rejects(invoke('post', { nombre: 'fake.pdf', tipo: 'application/pdf', contenido: Buffer.from('Not PDF').toString('base64') }), error => error.statusCode === 400);
  t.mock.method(ViajeNacionalModel, 'findOneAndUpdate', () => ({ select: async () => null }));
  await assert.rejects(invoke('post', { nombre: 'receipt.pdf', tipo: 'application/pdf', contenido: Buffer.from('%PDF-1.4').toString('base64') }), error => error.statusCode === 404);
});

test('inline filenames preserve accents safely without allowing header injection', () => {
  const { inlineFileDisposition } = require('../src/shared/fileDisposition');
  const value = inlineFileDisposition('Comprobante José 123.pdf');
  assert.ok(value.includes("filename*=UTF-8''Comprobante%20Jos%C3%A9%20123.pdf"));
  assert.ok(!inlineFileDisposition('pago\r\nX-Test: value.pdf').includes('\r'));
  assert.ok(!inlineFileDisposition('pago\r\nX-Test: value.pdf').includes('\n'));
});
