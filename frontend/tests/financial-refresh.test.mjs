import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('financial writes notify mounted balances only after a successful save', async t => {
  const source = await readFile(new URL('../src/services/api.js', import.meta.url), 'utf8');
  const { default: api } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
  const previousFetch = globalThis.fetch, previousWindow = globalThis.window;
  t.after(() => { globalThis.fetch = previousFetch; if (previousWindow === undefined) delete globalThis.window; else globalThis.window = previousWindow; });
  const target = new EventTarget();
  globalThis.window = target;
  let notifications = 0;
  target.addEventListener('financial-data-changed', () => notifications++);
  globalThis.fetch = async () => new Response(JSON.stringify({ data: { estado: 'pagado' } }), { status: 200 });
  await api.patch('/facturacion/pagos/nacionales/123', { estado: 'pagado' });
  await api.post('/facturacion/pagos/nacionales/recibo-viaje/123', {});
  await api.delete('/facturacion/pagos/nacionales/123');
  assert.equal(notifications, 3);
  await api.get('/facturacion/pagos/nacionales/123');
  await api.patch('/proveedores/123', {});
  assert.equal(notifications, 3);
  globalThis.fetch = async () => new Response(JSON.stringify({ message: 'Guardado rechazado' }), { status: 409 });
  await assert.rejects(api.patch('/facturacion/pagos/nacionales/123', {}), /Guardado rechazado/);
  assert.equal(notifications, 3);
});
