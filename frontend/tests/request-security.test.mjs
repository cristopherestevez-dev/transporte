import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateProxyRequest, readProxyBody, MAX_REQUEST_BYTES } from '../src/lib/request-security.mjs';
import { createLoginThrottle } from '../src/lib/login-throttle.mjs';

const origin = 'https://atlasops.com.ar';
const request = (headers = {}, body = '{}') => new Request(origin + '/api/backend/viajes', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body });

test('proxy rejects cross-site mutations, path traversal and non-JSON bodies', () => {
  assert.equal(validateProxyRequest(request({ origin }), ['viajes', 'nacionales'], origin), null);
  assert.equal(validateProxyRequest(request({ origin: 'https://evil.example' }), ['viajes'], origin), 403);
  assert.equal(validateProxyRequest(request({ 'sec-fetch-site': 'cross-site' }), ['viajes'], origin), 403);
  for (const segment of ['..', '.', 'usuarios/../sync', 'usuarios\\sync', '\u0000']) assert.equal(validateProxyRequest(request(), [segment], origin), 400);
  assert.equal(validateProxyRequest(request({ 'content-type': 'text/plain' }), ['viajes'], origin), 415);
  assert.equal(validateProxyRequest(request({ 'content-length': String(MAX_REQUEST_BYTES + 1) }), ['viajes'], origin), 413);
});

test('body limit is enforced on streamed bytes even without Content-Length', async () => {
  const body = new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array(MAX_REQUEST_BYTES)); controller.enqueue(new Uint8Array(1)); controller.close(); } });
  await assert.rejects(readProxyBody(new Request(origin, { method: 'POST', body, duplex: 'half' })), error => error.status === 413);
  assert.equal(await readProxyBody(request({}, '{"detalle":"camión"}')), '{"detalle":"camión"}');
  assert.equal(await readProxyBody(new Request(origin, { method: 'DELETE' })), undefined);
});

test('login limits attempts by address, expires and bounds memory for rotating identities', () => {
  const allow = createLoginThrottle({ limit: 2, windowMs: 100, maxEntries: 2 });
  const a = { 'x-forwarded-for': '192.0.2.1' }, b = { 'x-forwarded-for': '192.0.2.2' };
  assert.equal(allow(a, 0), true); assert.equal(allow(a, 1), true); assert.equal(allow(a, 2), false);
  assert.equal(allow(b, 3), true);
  assert.equal(allow({ 'x-forwarded-for': '192.0.2.3' }, 4), false);
  assert.equal(allow(a, 101), true);
});
