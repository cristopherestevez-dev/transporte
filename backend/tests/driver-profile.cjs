const { test } = require('node:test');
const assert = require('node:assert/strict');

test('license status uses Argentina calendar days, including expiration day and midnight', async () => {
  const { driverLicense } = await import('../../frontend/src/lib/driver-license.mjs');
  const now = new Date('2026-12-03T02:59:00Z'); // December 2 in Argentina.
  assert.equal(driverLicense('2026-12-02', now).label, 'Vence hoy');
  assert.equal(driverLicense('2026-12-01', now).label, 'Vencida');
  assert.equal(driverLicense('2026-12-03', now).detail, 'Vence en 1 día.');
  assert.equal(driverLicense('2026-12-02', new Date('2026-12-03T03:00:00Z')).label, 'Vencida');
  assert.equal(driverLicense('2027-06-15', now).label, 'Vigente');
  assert.equal(driverLicense('2027-01-02', now).date, '02/01/2027');
  assert.equal(driverLicense('', now).label, 'Sin fecha');
  assert.equal(driverLicense('2027-02-30', now).date, 'Fecha inválida');
  assert.equal(driverLicense('invalid', now).date, 'Fecha inválida');
});

test('drivers receive the profile permission and it can be configured with other own-data permissions', async () => {
  const { PerfilModel, permisosPorPerfil, actualizarPermisosPerfil } = require('../src/modules/usuarios/perfiles.service');
  const { tenantContext } = require('../src/shared/tenant');
  const originalFind = PerfilModel.find, originalUpdate = PerfilModel.findOneAndUpdate;
  try {
    PerfilModel.find = async () => [];
    assert.ok((await permisosPorPerfil('company-a')).chofer.includes('mi-perfil'));
    PerfilModel.findOneAndUpdate = async (_filter, update) => ({ toObject: () => update.$set });
    await tenantContext.run({ empresaId: 'company-a' }, async () => {
      const result = await actualizarPermisosPerfil('chofer', ['mis-viajes', 'mi-camion', 'mi-perfil'], 'security@example.com');
      assert.ok(result.permisos.includes('mi-perfil'));
      await assert.rejects(actualizarPermisosPerfil('chofer', ['mi-perfil', 'choferes'], 'security@example.com'), error => error.statusCode === 400);
    });
  } finally { PerfilModel.find = originalFind; PerfilModel.findOneAndUpdate = originalUpdate; }
});
