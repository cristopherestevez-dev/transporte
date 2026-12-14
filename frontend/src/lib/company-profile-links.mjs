const taxId = value => String(value || '').replace(/\D/g, '');

export function companyProfileHref(invoice, entities, direction) {
  const cuit = taxId(invoice.cuit);
  if (!cuit) return null;
  const matches = entities.filter(entity => taxId(entity.cuil_cuit) === cuit && (entity._id || entity.id));
  if (matches.length !== 1) return null;
  const id = encodeURIComponent(matches[0]._id || matches[0].id);
  return direction === 'recibida' ? `/empresas/fleteros/${id}` : `/empresas/${id}`;
}
