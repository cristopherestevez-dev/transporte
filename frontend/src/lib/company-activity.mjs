export function tripPerformer(trip) {
  if (!['chofer', 'fletero'].includes(trip.tipoRealizador)) return 'Sin asignar';
  return `${trip.tipoRealizador === 'chofer' ? 'Chofer' : 'Fletero'}: ${trip.realizadoPor || 'Sin nombre disponible'}`;
}

export function companyActivity(invoices, trips, entityType = 'proveedor') {
  const rows = invoices.map(invoice => ({ ...invoice, trips: [] }));
  for (const trip of trips) {
    const direction = entityType === 'fletero' ? 'recibida' : trip.direccion_facturacion || 'emitida';
    const endpoint = `${direction === 'recibida' ? 'pagos' : 'cobranzas'}/${trip.scope}`;
    const explicit = rows.filter(row => !row.isTrip && row.endpoint?.endsWith(`/${trip.scope}`) && (row.viajeIds?.includes(String(trip._id || trip.id)) || row.viajeId === String(trip._id || trip.id)));
    const matching = explicit.length ? explicit : trip.tipo_comprobante && trip.numero_comprobante
      ? rows.filter(row => !row.isTrip && !row.viajeId && !row.viajeIds?.length && row.endpoint === endpoint && row.tipo_comprobante === trip.tipo_comprobante && String(row.numero_comprobante).trim() === String(trip.numero_comprobante).trim()) : [];
    if (explicit.length || matching.length === 1) matching.forEach(row => row.trips.push(trip));
    else rows.push({
      ...trip, isTrip: true, endpoint: `viajes/${trip.scope}`, trips: [trip], fecha: trip.fecha_salida || '',
      detalle: [trip.origen, trip.destino].filter(Boolean).join(' → ') + (trip.carga ? ` · ${trip.carga}` : '') + (trip.detalle ? `\n${trip.detalle}` : ''),
      origen: trip.scope === 'internacionales' ? 'Viaje Internacional' : 'Viaje Nacional',
    });
  }
  return rows.flatMap(row => row.trips.length > 1
    ? row.trips.map(trip => ({ ...row, trips: [trip] }))
    : [row]).sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));
}
