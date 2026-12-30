const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const uri = process.env.SECURITY_MONGODB_URI;
assert.ok(uri, 'Set SECURITY_MONGODB_URI to an isolated local MongoDB');
const address = new URL(uri);
assert.ok(['127.0.0.1', 'localhost'].includes(address.hostname), 'Integration tests only allow loopback MongoDB');
assert.ok(['27019', '27020'].includes(address.port), 'Use a dedicated test port, never the application database');
process.env.JWT_SECRET = randomBytes(32).toString('hex');
const app = require('../../src/app').default;
const { tenantContext } = require('../../src/shared/tenant');
const { env } = require('../../src/config/env');
const { EmpresaOperadora } = require('../../src/modules/usuarios/empresas.model');
const { Usuario } = require('../../src/modules/usuarios/usuarios.model');
const { ChoferModel } = require('../../src/modules/choferes/choferes.model');
const { ViajeNacionalModel } = require('../../src/modules/viajes/viajes.model');
const { CobranzaNacionalModel } = require('../../src/modules/facturacion/facturacion.model');
const { Planilla } = require('../../src/modules/choferes/planillas.routes');

test('real MongoDB: application workflows and security boundaries', { timeout: 120000 }, async t => {
  const dbName = 'security_integration_' + randomBytes(12).toString('hex');
  let server;
  let connected = false;
  try {
    await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 15000 }); connected = true;
    const topology = await mongoose.connection.db.admin().command({ hello: 1 });
    const replica = !!topology.setName;
    assert.equal(replica, process.env.SECURITY_EXPECT_REPLICA === 'true');
    for (let i = 0; i < 60; i++) {
      if ((await mongoose.connection.db.admin().command({ hello: 1 })).isWritablePrimary) break;
      await delay(250);
    }
    await Promise.all(Object.values(mongoose.models).map(model => model.init()));
    const a = await EmpresaOperadora.create({ nombre: 'Test A', codigo: 'security-a', creadaPor: 'security@test.invalid' });
    const b = await EmpresaOperadora.create({ nombre: 'Test B', codigo: 'security-b', creadaPor: 'security@test.invalid' });
    const users = {};
    for (const [key, company] of [['a', a], ['b', b]]) users[key] = await Usuario.create({ email: key + '@security.invalid', nombre: key, empresaId: String(company._id), activo: true, estado: 'aprobado', perfiles: ['operador_logistico', 'operador_administrativo', 'operador_seguridad'], perfil: 'operador_logistico' });
    const driver = await tenantContext.run({ empresaId: String(a._id) }, () => ChoferModel.create({ nombre: 'Chofer de prueba', dni: '12345678' }));
    users.driver = await Usuario.create({ email: 'driver@security.invalid', nombre: 'Driver', empresaId: String(a._id), choferId: String(driver._id), activo: true, estado: 'aprobado', perfiles: ['chofer'], perfil: 'chofer' });
    server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
    const base = 'http://127.0.0.1:' + server.address().port + '/api';
    async function request(key, role, method, route, body, expected = 200) {
      const token = key ? jwt.sign({ email: users[key].email, perfil: role, purpose: 'session' }, env.JWT_SECRET, { expiresIn: 120, issuer: 'transporte-frontend', audience: 'transporte-api' }) : null;
      const response = await fetch(base + route, { method, headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) });
      const data = response.headers.get('content-type')?.includes('application/pdf') ? Buffer.from(await response.arrayBuffer()) : await response.json();
      assert.equal(response.status, expected, method + ' ' + route + ': ' + JSON.stringify(data));
      return data.data ?? data;
    }
    const log = (method, route, body, expected) => request('a', 'operador_logistico', method, route, body, expected);
    const admin = (method, route, body, expected) => request('a', 'operador_administrativo', method, route, body, expected);
    const other = (method, route, body, expected) => request('b', 'operador_administrativo', method, route, body, expected);
    let provider, trip, invoice, sheet;
    const invoiceInput = { fecha: '2026-01-25', razon_social: 'Proveedor de prueba', cuit: '30657933763', tipo_comprobante: 'factura_a', numero_comprobante: 'TEST-280', detalle: 'Transporte de prueba', moneda: 'ARS', monto: 2000, plazo: 30 };
    const pdf = Buffer.from('%PDF-1.4\nSecurity integration fixture\n%%EOF');
    const file = { nombre: 'prueba.pdf', tipo: 'application/pdf', contenido: pdf.toString('base64') };

    await t.test('authentication, profile escalation and query injection are rejected', async () => {
      await request(null, '', 'GET', '/proveedores', undefined, 401);
      await request('a', 'superadmin', 'GET', '/proveedores', undefined, 403);
      await request('driver', 'chofer', 'GET', '/facturacion/cobranzas/nacionales', undefined, 403);
      await log('POST', '/proveedores', { nombre: { $ne: null } }, 400);
      await log('GET', '/proveedores?filter%5B%24ne%5D=x', undefined, 400);
    });
    await t.test('tenant ownership overrides forged company and isolates CRUD and aggregates', async () => {
      provider = await log('POST', '/proveedores', { nombre: 'Proveedor de prueba', cuil_cuit: invoiceInput.cuit, tipo: 'EMPRESA', empresaId: String(b._id) }, 201);
      assert.equal(provider.empresaId, String(a._id));
      assert.deepEqual(await other('GET', '/proveedores'), []);
      await other('GET', '/proveedores/' + provider._id, undefined, 404);
      await request('b', 'operador_logistico', 'PATCH', '/proveedores/' + provider._id, { nombre: 'foreign' }, 404);
      await request('b', 'operador_logistico', 'DELETE', '/proveedores/' + provider._id, undefined, 404);
      const totals = await tenantContext.run({ empresaId: String(b._id) }, async () => await mongoose.model('Proveedor').aggregate([{ $count: 'count' }]));
      assert.deepEqual(totals, []);
    });
    await t.test('historical trip creates persistent code and can be edited', async () => {
      trip = await log('POST', '/viajes/nacionales', { origen: 'Mendoza', destino: 'Buenos Aires', detalle: 'Viaje histórico', fecha_salida: '2026-01-25', mesPlanilla: '2026-01', proveedorId: provider._id, tipoAsignacion: 'chofer', asignadoId: String(driver._id), pago: 1500 }, 201);
      assert.match(trip.codigoViaje, /^N\d+$/);
      const updated = await log('PATCH', '/viajes/nacionales/' + trip._id, { detalle: 'Actualizado' });
      assert.equal(updated.detalle, 'Actualizado');
      await request('b', 'operador_logistico', 'GET', '/viajes/nacionales/' + trip._id, undefined, 404);
    });
    await t.test('trip edits persist on the original document and company tables reload database values', async () => {
      const before = await ViajeNacionalModel.collection.countDocuments({ _id: new mongoose.Types.ObjectId(trip._id) });
      const changes = { origen: 'Origen editado', destino: 'Destino editado', detalle: 'Detalle persistido', tarifaTotalAr: 1600000, tarifaTotalUsd: 250.5 };
      await log('PATCH', '/viajes/nacionales/' + trip._id, changes);
      const stored = await ViajeNacionalModel.collection.findOne({ _id: new mongoose.Types.ObjectId(trip._id) });
      const read = await log('GET', '/viajes/nacionales/' + trip._id);
      const companyTrips = await log('GET', '/proveedores/' + provider._id + '/viajes');
      const row = companyTrips.find(item => item._id === trip._id);
      for (const [key, value] of Object.entries(changes)) {
        assert.equal(stored[key], value);
        assert.equal(read[key], value);
        assert.equal(row[key], value);
      }
      assert.equal(await ViajeNacionalModel.collection.countDocuments({ _id: new mongoose.Types.ObjectId(trip._id) }), before);
    });
    await t.test('driver round trips preserve individual tariffs and save shared expenses atomically', async () => {
      const legs = [];
      for (let i = 0; i < 2; i++) legs.push(await log('POST', '/viajes/nacionales', {
        origen: i ? 'Buenos Aires' : 'Mendoza', destino: i ? 'Mendoza' : 'Buenos Aires',
        fecha_salida: '2026-02-0' + (i + 1), mesPlanilla: '2026-02', tipoAsignacion: 'chofer', asignadoId: String(driver._id),
        montoViajeChoferAr: i ? 150000 : 100000, tarifaTotalAr: 900000, peajeAr: i ? 2000 : 3000,
      }, 201));
      for (let i = 0; i < legs.length; i++) legs[i] = await log('GET', '/viajes/nacionales/' + legs[i]._id);
      const endpoint = '/planillas-chofer/chofer/' + driver._id + '/recorridos';
      const ref = leg => ({ tipo: 'nacional', id: leg._id, version: leg.updatedAt });
      const body = { ida: ref(legs[0]), vuelta: ref(legs[1]) };
      await request('b', 'operador_logistico', 'POST', endpoint, body, replica ? 404 : 503);
      const linked = await log('POST', endpoint, body, replica ? 201 : 503);
      if (!replica) {
        for (const leg of legs) assert.ok(!(await log('GET', '/viajes/nacionales/' + leg._id)).recorridoChoferId);
        return;
      }
      assert.equal(linked.length, 2);
      assert.equal(linked[0].recorridoChoferOrden, 'ida');
      assert.equal(linked[1].recorridoChoferOrden, 'vuelta');
      assert.equal(linked[0].recorridoChoferId, linked[1].recorridoChoferId);
      for (let i = 0; i < 2; i++) {
        assert.equal(linked[i].montoViajeChoferAr, legs[i].montoViajeChoferAr);
        assert.equal(linked[i].peajeAr, legs[i].peajeAr);
      }
      const route = endpoint + '/' + linked[0].recorridoChoferId;
      await log('POST', endpoint, { ida: ref(linked[0]), vuelta: ref(linked[1]) }, 409);
      await log('PATCH', '/viajes/nacionales/' + legs[0]._id, { mesPlanilla: '2026-03' }, 409);
      await log('DELETE', '/viajes/nacionales/' + legs[0]._id, undefined, 409);
      await log('PATCH', route, { viajes: linked.map(leg => ({ ...ref(leg), cambios: { tarifaTotalAr: 1 } })) }, 400);
      await log('PATCH', route, { viajes: linked.map(leg => ({ ...ref(leg), version: '2020-01-01T00:00:00.000Z', cambios: { peajeAr: 0 } })) }, 409);
      const saved = await log('PATCH', route, { viajes: linked.map((leg, i) => ({ ...ref(leg), cambios: { peajeAr: i ? 0 : 7000 } })) });
      for (let i = 0; i < 2; i++) {
        const stored = await log('GET', '/viajes/nacionales/' + legs[i]._id);
        assert.equal(stored.peajeAr, i ? 0 : 7000);
        assert.equal(stored.montoViajeChoferAr, legs[i].montoViajeChoferAr);
        assert.equal(stored.tarifaTotalAr, 900000);
        assert.equal(stored._id, legs[i]._id);
      }
      const separate = await log('POST', route + '/separar', {});
      assert.equal(separate.length, 2);
      for (const leg of separate) {
        assert.equal(leg.recorridoChoferId, null);
        assert.equal(leg.recorridoChoferOrden, null);
        assert.equal(leg.peajeAr, saved.find(row => row._id === leg._id).peajeAr);
      }
    });
    await t.test('a provider trip assigned to a carrier appears on both sides and carrier cost edits preserve the provider amount', async () => {
      const carrier = await log('POST', '/fleteros', { nombre: 'Fletero doble relación', cuil_cuit: '30123456789', tipo: 'EMPRESA' }, 201);
      const base = { origen: 'Mendoza', destino: 'Buenos Aires', fecha_salida: '2026-03-01', proveedorId: provider._id, tipoAsignacion: 'fletero', asignadoId: carrier._id, direccion_facturacion: 'emitida', tarifaTotalAr: 1000000, montoFleteroAr: 700000, tipo_comprobante: 'factura_a', numero_comprobante: 'PROV-CARRIER' };
      for (const scope of ['nacionales', 'internacionales']) {
        const trip = await log('POST', '/viajes/' + scope, base, 201);
        for (const direction of ['emitida', 'recibida']) assert.ok((await log('GET', '/viajes/' + scope + '?direccion_facturacion=' + direction + '&pageSize=25')).some(row => row._id === trip._id));
        await log('PATCH', '/viajes/' + scope + '/' + trip._id, { montoFleteroAr: 650000, montoFleteroUsd: 0 });
        const saved = await log('GET', '/viajes/' + scope + '/' + trip._id);
        assert.equal(saved.tarifaTotalAr, 1000000);
        assert.equal(saved.montoFleteroAr, 650000);
        assert.equal(saved.numero_comprobante, 'PROV-CARRIER');
        assert.equal(saved.direccion_facturacion, 'emitida');
        const carrierRows = await log('GET', '/fleteros/' + carrier._id + '/viajes?facturacion=1');
        const row = carrierRows.find(row => row._id === trip._id);
        assert.equal(row.tarifaTotalAr, 650000);
        assert.equal(row.facturado, false);
        assert.ok(!(row.tipo_comprobante));
        const providerRows = await log('GET', '/proveedores/' + provider._id + '/viajes');
        assert.equal(providerRows.find(row => row._id === trip._id).tarifaTotalAr, 1000000);
        const payment = await admin('POST', '/facturacion/pagos/' + scope + '/recibo-viaje/' + trip._id, { monto: 650000, moneda: 'ARS', fecha: '2026-03-01', plazo: 0 }, 201);
        assert.equal(payment.payment.sinFactura, true);
        assert.equal(payment.payment.viajeId, trip._id);
      }
    });
    await t.test('invoice association, optimistic editing and financial tenant isolation', async () => {
      invoice = await admin('POST', '/facturacion/cobranzas/nacionales', { ...invoiceInput, viajeId: trip._id }, 201);
      assert.equal(invoice.viajeId, trip._id);
      invoice = await admin('PATCH', '/facturacion/cobranzas/nacionales/' + invoice._id, { detalle: 'Detalle de factura', version: invoice.updatedAt });
      await admin('PATCH', '/facturacion/cobranzas/nacionales/' + invoice._id, { detalle: 'Stale', version: '2020-01-01T00:00:00.000Z' }, 409);
      await other('GET', '/facturacion/cobranzas/nacionales/' + invoice._id, undefined, 404);
      await other('DELETE', '/facturacion/cobranzas/nacionales/' + invoice._id, undefined, 404);
    });
    await t.test('documents and invoice attachments round-trip bytes and block cross-tenant reads', async () => {
      const endpoint = '/facturacion/viajes/nacionales/' + trip._id + '/documentos';
      const document = await admin('POST', endpoint, file, 201);
      assert.deepEqual(await admin('GET', endpoint + '/' + document._id), pdf);
      await other('GET', endpoint + '/' + document._id, undefined, 404);
      const attachment = '/facturacion/cobranzas/nacionales/' + invoice._id + '/archivo';
      await admin('POST', attachment, file);
      assert.deepEqual(await admin('GET', attachment), pdf);
      await other('GET', attachment, undefined, 404);
      await admin('POST', endpoint, { ...file, contenido: Buffer.from('<script>invalid</script>').toString('base64') }, 400);
    });
    await t.test('legacy international invoice documents remain available after linking a trip', async () => {
      const international = await log('POST', '/viajes/internacionales', { origen: 'Mendoza', destino: 'Santiago', fecha_salida: '2026-01-25', proveedorId: provider._id }, 201);
      const legacy = await admin('POST', '/facturacion/cobranzas/internacionales', { ...invoiceInput, numero_comprobante: 'INT-DOC', tipo_comprobante: 'factura_e' }, 201);
      const endpoint = '/facturacion/cobranzas/internacionales/' + legacy._id + '/documentos';
      const doc = await admin('POST', endpoint, file, 201);
      assert.deepEqual(await admin('GET', endpoint + '/' + doc._id), pdf);
      await other('GET', endpoint, undefined, 404);
      await other('POST', endpoint, file, 404);
      await other('GET', endpoint + '/' + doc._id, undefined, 404);
      await admin('PATCH', '/facturacion/cobranzas/internacionales/' + legacy._id, { viajeId: international._id, version: legacy.updatedAt });
      assert.equal((await admin('GET', endpoint)).length, 1);
      assert.deepEqual(await admin('GET', endpoint + '/' + doc._id), pdf);
    });
    await t.test('fully paid carrier trips finish in trip lists, company profiles and the dashboard', async () => {
      const carrier = await log('POST', '/fleteros', { nombre: 'Fletero de prueba', cuil_cuit: '30123456789', tipo: 'EMPRESA' }, 201);
      for (const scope of ['nacionales', 'internacionales']) {
        const carrierTrip = await log('POST', '/viajes/' + scope, { origen: 'Mendoza', destino: 'Destino', fecha_salida: '2026-01-25', tipoAsignacion: 'fletero', asignadoId: carrier._id, proveedorId: provider._id }, 201);
        const route = '/facturacion/pagos/' + scope + '/recibo-viaje/' + carrierTrip._id;
        const fields = { monto: 1000, moneda: 'ARS', fecha: '2026-01-25', plazo: 0 };
        await other('POST', route, fields, 404);
        const registered = await admin('POST', route, fields, 201);
        assert.equal(registered.payment.tipo_comprobante, 'recibo');
        assert.equal(registered.payment.sinFactura, true);
        assert.equal(registered.payment.viajeId, carrierTrip._id);
        const retry = await admin('POST', route, fields);
        assert.equal(retry.payment._id, registered.payment._id);
        const endpoint = '/facturacion/pagos/' + scope + '/' + registered.payment._id;
        const movement = { fecha: '2026-01-25', monto: 400, metodos_pago: { transferencia: { enabled: true, monto: 400 } } };
        const partial = await admin('PATCH', endpoint, { historial_pagos: [movement] });
        assert.equal(partial.estado, 'pago_parcial');
        assert.equal(partial.monto_restante, 600);
        assert.equal((await log('GET', '/viajes/' + scope + '/' + carrierTrip._id)).estado, carrierTrip.estado);
        const paid = await admin('PATCH', endpoint, { historial_pagos: [...partial.historial_pagos, { ...movement, monto: 600, metodos_pago: { efectivo: { enabled: true, monto: 600 } } }] });
        assert.equal(paid.estado, 'pagado');
        assert.equal(paid.monto_restante, 0);
        assert.equal((await log('GET', '/viajes/' + scope + '/' + carrierTrip._id)).estado, 'finalizado');
        assert.equal((await log('GET', '/viajes/' + scope)).find(row => row._id === carrierTrip._id).estado, 'finalizado');
        assert.equal((await log('GET', '/fleteros/' + carrier._id + '/viajes')).find(row => row._id === carrierTrip._id).estado, 'finalizado');
        assert.equal((await log('GET', '/dashboard/recent-trips?pageSize=25')).find(row => row._id === carrierTrip._id).estado, 'finalizado');
      }
    });
    await t.test('one order creates and pays multiple unregistered carrier trips atomically', async () => {
      const carrier = await log('POST', '/fleteros', { nombre: 'Fletero agrupado', cuil_cuit: '30987654321', tipo: 'EMPRESA' }, 201);
      for (const scope of ['nacionales', 'internacionales']) {
        const trips = [];
        for (let i = 0; i < 3; i++) trips.push(await log('POST', '/viajes/' + scope, { origen: 'Origen', destino: 'Destino', fecha_salida: '2026-01-25', tipoAsignacion: 'fletero', asignadoId: carrier._id }, 201));
        const endpoint = '/facturacion/pagos/' + scope + '/orden-viajes';
        const body = { viajes: trips.map((trip, index) => ({ id: trip._id, monto: index ? 200 : 100 })), moneda: 'ARS', pago: { fecha: '2026-01-25', monto: 500, metodos_pago: { transferencia: { enabled: true, monto: 500 } } }, orden_pago_pdf: 'orden.pdf', orden_pago_url: 'data:application/pdf;base64,' + pdf.toString('base64') };
        await other('POST', endpoint, body, replica ? 404 : 503);
        if (!replica) { await admin('POST', endpoint, body, 503); }
        else {
          await admin('POST', endpoint, { ...body, pago: { ...body.pago, monto: 299 } }, 400);
          const recordsAfterFailure = await admin('GET', '/facturacion/pagos/' + scope);
          assert.equal(recordsAfterFailure.filter(row => trips.some(trip => trip._id === row.viajeId)).length, 0);
          for (const trip of trips) assert.equal((await log('GET', '/viajes/' + scope + '/' + trip._id)).estado, 'pendiente');
          const saved = await admin('POST', endpoint, body, 201);
          assert.equal(saved.length, 3);
          assert.ok(saved.every(row => row.estado === 'pagado' && row.monto_restante === 0 && row.orden_pago_url === body.orden_pago_url));
          for (const trip of trips) assert.equal((await log('GET', '/viajes/' + scope + '/' + trip._id)).estado, 'finalizado');
          await admin('POST', endpoint, body, 409);
        }
      }
    });
    await t.test('mixed order preserves an existing receipt and creates only the missing trip payment', { skip: !replica }, async () => {
      const carrier = await log('POST', '/fleteros', { nombre: 'Fletero mixto', cuil_cuit: '30777777777', tipo: 'EMPRESA' }, 201);
      const trips = [];
      for (let i = 0; i < 2; i++) trips.push(await log('POST', '/viajes/nacionales', { origen: 'Origen', destino: 'Destino', fecha_salida: '2026-01-25', tipoAsignacion: 'fletero', asignadoId: carrier._id }, 201));
      const first = await admin('POST', '/facturacion/pagos/nacionales/recibo-viaje/' + trips[0]._id, { monto: 1000, moneda: 'ARS', fecha: '2026-01-25', plazo: 0 }, 201);
      const partial = await admin('PATCH', '/facturacion/pagos/nacionales/' + first.payment._id, { historial_pagos: [{ fecha: '2026-01-25', monto: 400, metodos_pago: { efectivo: { enabled: true, monto: 400 } } }] });
      const body = { facturas: [{ id: partial._id, version: partial.updatedAt }], viajes: [{ id: trips[1]._id, monto: 2000 }], moneda: 'ARS', pago: { fecha: '2026-01-25', monto: 2600, metodos_pago: { transferencia: { enabled: true, monto: 2600 } } }, orden_pago_pdf: 'mixta.pdf', orden_pago_url: 'data:application/pdf;base64,' + pdf.toString('base64') };
      const endpoint = '/facturacion/pagos/nacionales/orden-viajes';
      await other('POST', endpoint, body, 404);
      await admin('POST', endpoint, { ...body, pago: { ...body.pago, monto: 2500 } }, 400);
      const afterFailure = await admin('GET', '/facturacion/pagos/nacionales');
      assert.equal(afterFailure.filter(row => row.viajeId === trips[1]._id).length, 0);
      assert.equal(afterFailure.find(row => row._id === partial._id).monto_pagado, 400);
      const saved = await admin('POST', endpoint, body, 201);
      assert.equal(saved.length, 2);
      assert.ok(saved.every(row => row.estado === 'pagado' && row.monto_restante === 0));
      const existing = saved.find(row => row._id === partial._id);
      assert.equal(existing.historial_pagos.length, 2);
      assert.equal(existing.historial_pagos[1].monto, 600);
      await admin('POST', endpoint, body, 409);
    });
    await t.test('payment differences require excess confirmation and preserve partial and credit balances', async () => {
      const invoice = await admin('POST', '/facturacion/pagos/nacionales', { fecha: '2026-01-25', razon_social: 'Diferencias', cuit: '30123456001', tipo_comprobante: 'factura_a', numero_comprobante: 'DIF-1', moneda: 'ARS', monto: 1000, plazo: 30 }, 201);
      const endpoint = '/facturacion/pagos/nacionales/' + invoice._id;
      const movement = amount => ({ fecha: '2026-01-25', monto: amount, metodos_pago: { efectivo: { enabled: true, monto: amount } } });
      const partial = await admin('PATCH', endpoint, { historial_pagos: [movement(990)] });
      assert.equal(partial.estado, 'pago_parcial'); assert.equal(partial.monto_restante, 10);
      const body = { historial_pagos: [...partial.historial_pagos, movement(15)] };
      await admin('PATCH', endpoint, body, 400);
      const paid = await admin('PATCH', endpoint, { ...body, confirmar_diferencia: true });
      assert.equal(paid.estado, 'pagado'); assert.equal(paid.monto_restante, -5); assert.equal(paid.monto_pagado, 1005);
    });
    await t.test('group orders distribute partial and excess amounts without losing funds', { skip: !replica }, async () => {
      for (const scope of ['nacionales', 'internacionales']) {
        for (const amount of [50, 199, 205]) {
          const rows = [];
          for (let i = 0; i < 2; i++) rows.push(await admin('POST', '/facturacion/pagos/' + scope, { fecha: '2026-01-25', razon_social: 'Diferencias grupo', cuit: '30123456002', tipo_comprobante: 'factura_a', numero_comprobante: `DIF-${amount}-${i}`, moneda: 'ARS', monto: 100, plazo: 30 }, 201));
          const body = { facturas: rows.map(row => ({ id: row._id, version: row.updatedAt })), pago: { fecha: '2026-01-25', monto: amount, metodos_pago: { efectivo: { enabled: true, monto: amount } } }, orden_pago_pdf: 'diferencia.pdf', orden_pago_url: 'data:application/pdf;base64,' + pdf.toString('base64') };
          const endpoint = '/facturacion/pagos/' + scope + '/orden-agrupada';
          await admin('POST', endpoint, body, 400);
          const saved = await admin('POST', endpoint, { ...body, confirmar_diferencia: true }, 201);
          assert.equal(saved.reduce((sum, row) => sum + row.monto_pagado, 0), amount);
          assert.equal(saved.reduce((sum, row) => sum + row.monto_restante, 0), 200 - amount);
          assert.equal(saved[0].estado, amount < 100 ? 'pago_parcial' : 'pagado');
          assert.equal(saved[1].estado, amount >= 200 ? 'pagado' : amount > 100 ? 'pago_parcial' : 'pendiente');
        }
      }
    });
    await t.test('users can cancel an unpaid difference without recording fictitious funds', async () => {
      const invoice = await admin('POST', '/facturacion/pagos/nacionales', { fecha: '2026-01-25', razon_social: 'Cancelacion', cuit: '30123456003', tipo_comprobante: 'factura_a', numero_comprobante: 'CANCEL-1', moneda: 'ARS', monto: 1000, plazo: 30 }, 201);
      const endpoint = '/facturacion/pagos/nacionales/' + invoice._id;
      const body = { cancelar_saldo: true, historial_pagos: [{ fecha: '2026-01-25', monto: 990, metodos_pago: { efectivo: { enabled: true, monto: 990 } } }] };
      await admin('PATCH', endpoint, body, 400);
      const saved = await admin('PATCH', endpoint, { ...body, confirmar_diferencia: true });
      assert.equal(saved.estado, 'pagado'); assert.equal(saved.monto_pagado, 990); assert.equal(saved.monto_restante, 0); assert.equal(saved.ajuste_saldo, 10);
    });
    await t.test('partial grouped orders can cancel the remaining debt including unpaid rows', { skip: !replica }, async () => {
      const rows = [];
      for (let i = 0; i < 2; i++) rows.push(await admin('POST', '/facturacion/pagos/nacionales', { fecha: '2026-01-25', razon_social: 'Cancelacion grupo', cuit: '30123456004', tipo_comprobante: 'factura_a', numero_comprobante: `CANCEL-G-${i}`, moneda: 'ARS', monto: 100, plazo: 30 }, 201));
      const body = { facturas: rows.map(row => ({ id: row._id, version: row.updatedAt })), confirmar_diferencia: true, cancelar_saldo: true, pago: { fecha: '2026-01-25', monto: 50, metodos_pago: { efectivo: { enabled: true, monto: 50 } } }, orden_pago_pdf: 'cancelacion.pdf', orden_pago_url: 'data:application/pdf;base64,' + pdf.toString('base64') };
      const saved = await admin('POST', '/facturacion/pagos/nacionales/orden-agrupada', body, 201);
      assert.ok(saved.every(row => row.estado === 'pagado' && row.monto_restante === 0));
      assert.equal(saved.reduce((sum, row) => sum + (row.monto_pagado || 0), 0), 50);
      assert.equal(saved.reduce((sum, row) => sum + row.ajuste_saldo, 0), 150);
    });
    await t.test('paid trips respect pending invoices, cancelled trips and company boundaries', async () => {
      const carrier = await log('POST', '/fleteros', { nombre: 'Fletero finalizacion', cuil_cuit: '30111112222', tipo: 'EMPRESA' }, 201);
      const trip = await log('POST', '/viajes/nacionales', { origen: 'Origen', destino: 'Destino', fecha_salida: '2026-01-25', tipoAsignacion: 'fletero', asignadoId: carrier._id }, 201);
      const invoice = { fecha: '2026-01-25', razon_social: carrier.nombre, cuit: carrier.cuil_cuit, tipo_comprobante: 'factura_a', moneda: 'ARS', monto: 100, plazo: 30, viajeId: trip._id };
      const first = await admin('POST', '/facturacion/pagos/nacionales', { ...invoice, numero_comprobante: 'FIN-1' }, 201);
      const second = await admin('POST', '/facturacion/pagos/nacionales', { ...invoice, numero_comprobante: 'FIN-2' }, 201);
      const pay = amount => ({ historial_pagos: [{ fecha: '2026-01-25', monto: amount, metodos_pago: { efectivo: { enabled: true, monto: amount } } }] });
      await other('PATCH', '/facturacion/pagos/nacionales/' + first._id, pay(100), 404);
      assert.equal((await log('GET', '/viajes/nacionales/' + trip._id)).estado, 'pendiente');
      await admin('PATCH', '/facturacion/pagos/nacionales/' + first._id, pay(100));
      assert.equal((await log('GET', '/viajes/nacionales/' + trip._id)).estado, 'pendiente');
      await admin('PATCH', '/facturacion/pagos/nacionales/' + second._id, { ...pay(95), confirmar_diferencia: true, cancelar_saldo: true });
      assert.equal((await log('GET', '/viajes/nacionales/' + trip._id)).estado, 'finalizado');
      const cancelled = await log('POST', '/viajes/nacionales', { origen: 'Cancelado', destino: 'Destino', fecha_salida: '2026-01-25', tipoAsignacion: 'fletero', asignadoId: carrier._id, estado: 'cancelado' }, 201);
      const last = await admin('POST', '/facturacion/pagos/nacionales', { ...invoice, viajeId: cancelled._id, numero_comprobante: 'FIN-3' }, 201);
      await admin('PATCH', '/facturacion/pagos/nacionales/' + last._id, { ...pay(105), confirmar_diferencia: true });
      assert.equal((await log('GET', '/viajes/nacionales/' + cancelled._id)).estado, 'cancelado');
    });
    await t.test('close, reopen and reclose historical sheet keep ID and audit trail', async () => {
      sheet = await log('POST', '/planillas-chofer', { choferId: String(driver._id), mes: '2026-01' }, 201);
      await other('GET', '/planillas-chofer/' + sheet._id, undefined, 404);
      await log('POST', '/planillas-chofer/' + sheet._id + '/reabrir', {});
      const reclosed = await log('POST', '/planillas-chofer', { choferId: String(driver._id), mes: '2026-01' }, 201);
      assert.equal(reclosed._id, sheet._id);
      const stored = await Planilla.findById(sheet._id).select('+historialReaperturas');
      assert.equal(stored.historialReaperturas.length, 1);
      assert.equal(stored.neto, 1500);
    });
    await t.test('invoice creates its trip atomically or resumes standalone without duplicates', async () => {
      const input = { ...invoiceInput, numero_comprobante: 'TEST-281', nuevoViaje: { entidadId: provider._id, tipoEntidad: 'proveedor', origen: 'Rosario', destino: 'Mendoza', fecha_salida: '2026-01-26' } };
      const created = await admin('POST', '/facturacion/cobranzas/nacionales', input, 201);
      assert.ok(created.viajeId);
      const stored = await log('GET', '/viajes/nacionales/' + created.viajeId);
      assert.match(stored.codigoViaje, /^N\d+$/);
      await admin('POST', '/facturacion/cobranzas/nacionales', input, 409);
      await tenantContext.run({ empresaId: String(a._id) }, async () => {
        assert.equal(await CobranzaNacionalModel.countDocuments({ _id: created._id }), 1);
        assert.equal(await ViajeNacionalModel.countDocuments({ _id: created.viajeId }), 1);
      });
    });
    await t.test('real transaction rollback does not leave partial records', { skip: !replica }, async () => {
      const id = new mongoose.Types.ObjectId();
      await assert.rejects(tenantContext.run({ empresaId: String(a._id) }, () => mongoose.connection.transaction(async session => {
        await ViajeNacionalModel.create([{ _id: id, origen: 'Rollback', destino: 'Rollback' }], { session });
        throw new Error('Intentional rollback');
      })), /Intentional rollback/);
      assert.equal(await ViajeNacionalModel.findById(id), null);
    });
    await t.test('group payment commits all invoices or refuses standalone without partial updates', async () => {
      const invoices = [];
      for (const [index, amount] of [100, 200].entries()) invoices.push(await admin('POST', '/facturacion/pagos/nacionales', { ...invoiceInput, numero_comprobante: 'GROUP-' + index, monto: amount }, 201));
      const body = {
        facturas: invoices.map(item => ({ id: item._id, version: item.updatedAt })),
        pago: { fecha: '2026-01-25', monto: 300, metodos_pago: { transferencia: { enabled: true, monto: 300 } } },
        orden_pago_pdf: 'orden.pdf', orden_pago_url: 'data:application/pdf;base64,' + file.contenido,
      };
      await admin('POST', '/facturacion/pagos/nacionales/orden-agrupada', body, replica ? 201 : 503);
      for (const invoice of invoices) {
        const saved = await admin('GET', '/facturacion/pagos/nacionales/' + invoice._id);
        assert.equal(saved.estado, replica ? 'pagado' : 'pendiente');
        assert.equal(saved.monto_pagado, replica ? invoice.monto : 0);
      }
      if (replica) await admin('POST', '/facturacion/pagos/nacionales/orden-agrupada', body, 409);
    });
    await t.test('startup migration preserves legacy IDs and is safe to repeat on real data', async () => {
      const { numerarRegistrosExistentes } = require('../../src/shared/numeroOperativo');
      const existing = new mongoose.Types.ObjectId(), missing = new mongoose.Types.ObjectId();
      await ViajeNacionalModel.collection.insertMany([
        { _id: existing, empresaId: String(a._id), origen: 'Legacy', destino: 'Existing', numeroOperativo: 900 },
        { _id: missing, empresaId: String(a._id), origen: 'Legacy', destino: 'Missing' },
      ]);
      await numerarRegistrosExistentes();
      const before = await ViajeNacionalModel.findById(missing).lean();
      assert.ok(before.numeroOperativo > 900);
      assert.equal((await ViajeNacionalModel.findById(existing)).codigoViaje, 'N900');
      await numerarRegistrosExistentes();
      const after = await ViajeNacionalModel.findById(missing).lean();
      assert.equal(String(after._id), String(missing));
      assert.equal(after.numeroOperativo, before.numeroOperativo);
      assert.equal(after.codigoViaje, before.codigoViaje);
    });
    await t.test('concurrent HTTP requests preserve independent company scopes', async () => {
      const ownB = await request('b', 'operador_logistico', 'POST', '/proveedores', { nombre: 'Proveedor B', cuil_cuit: '30999999999', tipo: 'EMPRESA' }, 201);
      await Promise.all(Array.from({ length: 12 }, async () => {
        const [rowsA, rowsB] = await Promise.all([admin('GET', '/proveedores'), other('GET', '/proveedores')]);
        assert.deepEqual(rowsA.map(row => row._id), [provider._id]);
        assert.deepEqual(rowsB.map(row => row._id), [ownB._id]);
      }));
    });
    await t.test('disabled users lose access even with an already signed token', async () => {
      await Usuario.updateOne({ _id: users.a._id }, { $set: { activo: false } });
      await admin('GET', '/facturacion/cobranzas/nacionales', undefined, 403);
    });
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    if (connected) {
      assert.equal(mongoose.connection.name, dbName);
      assert.match(dbName, /^security_integration_[a-f0-9]{24}$/);
      await mongoose.connection.dropDatabase();
    }
    await mongoose.disconnect();
  }
});
