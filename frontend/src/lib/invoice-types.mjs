export const invoiceTypes = {
  factura_a: 'Factura A', factura_b: 'Factura B', factura_c: 'Factura C', factura_e: 'Factura E',
  nota_credito: 'Nota de crédito', nota_debito: 'Nota de débito', recibo: 'Recibo',
};

export function invoiceTypeLabel(value) {
  if (!value) return '—';
  const key = String(value).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '_');
  if (invoiceTypes[key]) return invoiceTypes[key];
  const text = String(value).replaceAll('_', ' ').toLocaleLowerCase('es-AR');
  return text.charAt(0).toLocaleUpperCase('es-AR') + text.slice(1);
}
