// Legacy received-only trips used the general amount and invoice fields.
// Trips sold to a provider always keep their carrier cost in separate fields.
export function carrierTripView<T extends Record<string, any>>(trip: T) {
    const legacy = trip.direccion_facturacion === 'recibida';
    return { ...trip,
        tarifaTotalAr: trip.montoFleteroAr ?? (legacy ? trip.tarifaTotalAr : undefined),
        tarifaTotalUsd: trip.montoFleteroUsd ?? (legacy ? trip.tarifaTotalUsd : undefined),
        tipo_comprobante: trip.tipo_comprobante_fletero ?? (legacy ? trip.tipo_comprobante : ''),
        numero_comprobante: trip.numero_comprobante_fletero ?? (legacy ? trip.numero_comprobante : ''),
    };
}
