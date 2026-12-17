export const paymentKey = row => `${row.endpoint}/${row._id || row.id}`;
export const pendingPayment = row => Math.round((Number(row.monto || 0) - Number(row.monto_pagado || 0)) * 100) / 100;
export function canGroupPayment(row, selected = []) {
  if (row.isTrip) return !!row._id && ['nacionales', 'internacionales'].includes(row.scope) && selected.length < 50 && (!selected.length || !!selected[0].isTrip && selected[0].scope === row.scope);
  if (selected[0]?.isTrip) return false;
  if (row.isTrip || !row._id || !row.updatedAt || !row.endpoint?.startsWith('pagos/') || !row.moneda || ['pagado', 'cobrado'].includes(row.estado) || pendingPayment(row) <= 0 || row.tipo_comprobante === 'nota_credito') return false;
  const first = selected[0];
  const name = value => String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
  const taxId = value => String(value || '').replace(/\D/g, '');
  return selected.length < 50 && (!first || row.endpoint === first.endpoint && row.moneda === first.moneda && name(row.razon_social) === name(first.razon_social) && taxId(row.cuit) === taxId(first.cuit));
}
export function groupedPayment(rows) {
  if (!rows.length) return null;
  return { ...rows[0], monto: rows.reduce((sum, row) => sum + Math.round(Number(row.monto) * 100), 0) / 100, monto_pagado: rows.reduce((sum, row) => sum + Math.round(Number(row.monto_pagado || 0) * 100), 0) / 100 };
}
