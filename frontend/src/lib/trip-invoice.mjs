export function matchTripInvoice(rows, { tripId, taxId, number, invoiceType }) {
  const linked = rows.filter(row => (row.viajeIds?.includes(String(tripId)) || row.viajeId && String(row.viajeId) === String(tripId)));
  const matches = linked.length ? linked : taxId && number && invoiceType ? rows.filter(row =>
    !row.viajeId && !row.viajeIds?.length && String(row.cuit || '').replace(/\D/g, '') === String(taxId).replace(/\D/g, '') &&
    row.numero_comprobante?.trim() === number && row.tipo_comprobante === invoiceType,
  ) : [];
  if (matches.length > 1) return { status: 'ambiguous' };
  return matches.length ? { status: 'found', invoice: matches[0] } : { status: 'missing' };
}
