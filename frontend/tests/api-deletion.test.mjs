import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateProxyRequest } from '../src/lib/request-security.mjs';
const source = await readFile(new URL('../src/services/api.js', import.meta.url), 'utf8');
const { default: api } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
test('delete requests include the JSON header required by the proxy for empty streams', async t => {
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    const req = new Request('https://atlasops.com.ar' + path, { ...options, body: new ReadableStream({ start(controller) { controller.close(); } }), duplex: 'half' });
    assert.equal(req.headers.get('content-type'), 'application/json');
    assert.equal(validateProxyRequest(req, ['facturacion', 'pagos', 'nacionales', '123'], 'https://atlasops.com.ar'), null);
    return new Response(null, { status: 204 });
  });
  assert.equal(await api.delete('/facturacion/pagos/nacionales/123?version=2026-12-17'), true);
});
test('delete requests display server restrictions instead of generic HTTP errors', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ message: 'No se puede eliminar un comprobante con cobros, pagos u órdenes emitidas' }, { status: 409 }));
  await assert.rejects(api.delete('/facturacion/pagos/nacionales/123'), /No se puede eliminar un comprobante con cobros/);
  t.mock.method(globalThis, 'fetch', async () => new Response('Bad gateway', { status: 502 }));
  await assert.rejects(api.delete('/facturacion/pagos/nacionales/123'), /Error HTTP: 502/);
});

test('API validation errors identify the rejected field', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ message: 'Error de validación', errors: [{ field: 'orden_pago_url', message: 'La orden de pago PDF supera el tamaño máximo permitido' }] }, { status: 400 }));
  await assert.rejects(api.post('/facturacion/pagos/nacionales/orden-viajes', {}), /orden_pago_url: La orden de pago PDF supera/);
});
