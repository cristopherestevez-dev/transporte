const { test } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app').default;

test('billing access can read provider and carrier catalogs but cannot modify either catalog', () => {
  for (const catalog of ['proveedores', 'fleteros']) {
    const permission = app._router.stack.find(layer => layer.name === '<anonymous>' && layer.regexp.source.includes(catalog));
    assert.ok(permission, catalog);
    for (const method of ['GET', 'POST', 'PATCH', 'DELETE']) {
      let error;
      permission.handle({ method, user: { permisos: ['facturacion'] } }, {}, value => { error = value; });
      if (method === 'GET') assert.equal(error, undefined);
      else assert.equal(error?.statusCode, 403);
    }
    let error;
    permission.handle({ method: 'GET', user: { permisos: [] } }, {}, value => { error = value; });
    assert.equal(error?.statusCode, 403);
  }
});
