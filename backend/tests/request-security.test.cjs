const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { requestSecurity } = require('../src/shared/middleware/requestSecurity');
const { globalErrorHandler } = require('../src/shared/errors/errorMiddleware');

test('HTTP boundary rejects Mongo operators, prototype keys and malformed/oversized JSON', async () => {
  const app = express();
  app.use(express.json({ limit: '1kb', inflate: false }), requestSecurity);
  app.post('/', (req, res) => res.json(req.body));
  app.use(globalErrorHandler);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const url = `http://127.0.0.1:${server.address().port}/`;
  const post = body => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
  try {
    for (const body of ['{"$set":{"empresaId":"foreign"}}', '{"nested":{"$ne":null}}', '{"__proto__":{"admin":true}}', '{"nombre.apellido":"x"}', '{"constructor":{"prototype":{"admin":true}}}', '{']) {
      const response = await post(body);
      assert.equal(response.status, 400, body);
      assert.equal((await response.text()).includes('SyntaxError'), false);
    }
    assert.equal((await post(JSON.stringify({ detalle: 'x'.repeat(2000) }))).status, 413);
    const response = await post(JSON.stringify({ detalle: 'ARS $ 500.00', datos: [{ nombre: 'Camión' }] }));
    assert.equal(response.status, 200);
    assert.equal((await response.json()).detalle, 'ARS $ 500.00');
    let nested = {}; for (let i = 0; i < 43; i++) nested = { nested };
    assert.equal((await post(JSON.stringify(nested))).status, 400);
    assert.equal({}.admin, undefined);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
