export function invoiceRegistration(form, entities) {
  if (!['emitida', 'recibida'].includes(form.direction) || !['nacionales', 'internacionales'].includes(form.scope)) throw new Error('Dirección o ámbito inválido');
  const entity = entities.find(item => String(item._id || item.id) === form.entityId);
  if (!entity?.nombre || !entity.cuil_cuit) throw new Error('Seleccioná una empresa o fletero con CUIT registrado.');
  return {
    endpoint: `${form.direction === 'emitida' ? 'cobranzas' : 'pagos'}/${form.scope}`,
    payload: {
      fecha: form.fecha, detalle: form.detalle || '', razon_social: entity.nombre, cuit: entity.cuil_cuit,
      tipo_comprobante: form.tipo_comprobante, numero_comprobante: form.numero_comprobante,
      moneda: form.moneda, monto: Number(form.monto), plazo: Number(form.plazo),
      viajeId: form.viajeIds ? form.viajeIds[0] || null : form.viajeId || null,
      ...(form.viajeIds ? { viajeIds: [...new Set(form.viajeIds)] } : {}),
    },
  };
}
