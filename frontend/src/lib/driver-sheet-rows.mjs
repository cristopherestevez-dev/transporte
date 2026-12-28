export function driverSheetRows(trips, rates) {
  const dolarRate = rates?.USD ?? 0;
  const clpRate = rates?.CLP ?? 0;
  // Mapear viajes a estructura de filas con calculos
    const orderedTrips = [...trips].sort((a, b) =>
      (b.fecha_salida || "").localeCompare(a.fecha_salida || "") ||
      (b.createdAt || "").localeCompare(a.createdAt || "") ||
      String(b._id || "").localeCompare(String(a._id || "")),
    );
    return orderedTrips.map(t => {
      const tripId = t._id || t.id;
      // Only use tenant-authorized server data, never a previous account's cache.
      const getVal = (key, defaultValue) => {
        if (t[key] !== undefined && t[key] !== null) return t[key];
        return defaultValue;
      };

      const montoViajeChoferAr = parseFloat(getVal("montoViajeChoferAr", 0)) || 0;
      const tarifaChoferPorcentaje = Number(getVal("tarifaChoferPorcentaje", 10));
      const tarifaChoferAr = Number(getVal("tarifaChoferAr", montoViajeChoferAr * (tarifaChoferPorcentaje / 100)));

      const montoViajeChoferUsd = parseFloat(getVal("montoViajeChoferUsd", 0)) || 0;
      const tarifaChoferUsd = Number(getVal("tarifaChoferUsd", montoViajeChoferUsd * (tarifaChoferPorcentaje / 100)));
      
      let tarifaChoferUsdAr = 0;
      if (getVal("tarifaChoferUsdAr", null) !== null) {
        tarifaChoferUsdAr = parseFloat(getVal("tarifaChoferUsdAr", 0)) || 0;
      } else {
        tarifaChoferUsdAr = tarifaChoferUsd * dolarRate;
      }

      const estadiaCh = parseFloat(getVal("estadiaCh", 0)) || 0;
      const estadiaAr = parseFloat(getVal("estadiaAr", 0)) || 0;

      // TOTAL CHOFER (en ARS)
      // tarifaChoferAr (ARS) + tarifaChoferUsdAr (ARS) + (estadiaCh * clpRate) (ARS) + estadiaAr (ARS)
      const totalChofer =
        tarifaChoferAr +
        tarifaChoferUsdAr +
        (estadiaCh * clpRate) +
        estadiaAr;

      // Viaticos Chile
      const viaticoChileno = parseFloat(getVal("viaticoChileno", 0)) || 0;
      const peajeCh = parseFloat(getVal("peajeCh", 0)) || 0;
      const devolCh = parseFloat(getVal("devolCh", 0)) || 0;
      const restoCh = viaticoChileno - peajeCh - devolCh;

      // Viaticos Argentina
      const viaticoArgentino = parseFloat(getVal("viaticoArgentino", 0)) || 0;
      const peajeAr = parseFloat(getVal("peajeAr", 0)) || 0;
      const devolAr = parseFloat(getVal("devolAr", 0)) || 0;
      const restoAr = viaticoArgentino - peajeAr - devolAr;

      // Adelantos
      const adelantoMonto = parseFloat(getVal("adelantoMonto", 0)) || 0;
      const adelantoMoneda = getVal("adelantoMoneda", "ARS");
      
      let adelantoAr = 0;
      if (adelantoMoneda === "ARS") {
        adelantoAr = adelantoMonto;
      } else if (adelantoMoneda === "CLP") {
        adelantoAr = adelantoMonto * clpRate;
      } else if (adelantoMoneda === "USD") {
        adelantoAr = adelantoMonto * dolarRate;
      }

      // Subtotal (en ARS antes de adelantos)
      // totalChofer (ARS) - (restoCh * clpRate) (ARS) - restoAr (ARS)
      const subtotal = totalChofer - (restoCh * clpRate) - restoAr;

      // Pago (Final net payment = Subtotal - Adelantos)
      const pago = subtotal - adelantoAr;

      return {
        id: tripId,
        updatedAt: t.updatedAt,
        recorridoChoferId: t.recorridoChoferId || null,
        recorridoChoferOrden: t.recorridoChoferOrden || null,
        soloLectura: Boolean(t.soloLectura),
        tipoViaje: t.tipoViaje || "nacional",
        numeroOperativo: t.numeroOperativo,
        codigoViaje: t.codigoViaje,
        fecha: t.fecha_salida || "",
        viaje: `${t.origen} - ${t.destino}`,
        proveedor: t.proveedor || "",
        contenedor: t.carga || "",
        camionPatente: t.camionPatente,
        semirremolquePatente: t.semirremolquePatente,
        montoViajeChoferAr,
        tarifaChoferPorcentaje,
        tarifaChoferAr,
        montoViajeChoferUsd,
        tarifaChoferUsd,
        tarifaChoferUsdAr,
        estadiaCh,
        estadiaAr,
        totalChofer: Number(getVal("totalChofer", totalChofer)),
        viaticoChileno,
        peajeCh,
        devolCh,
        restoCh: Number(getVal("restoCh", restoCh)),
        restoChAr: getVal("restoChAr", null),
        viaticoArgentino,
        peajeAr,
        devolAr,
        restoAr: Number(getVal("restoAr", restoAr)),
        adelantoEliminado: Boolean(getVal("adelantoEliminado", false)),
        adelantosAdicionales: getVal("adelantosAdicionales", []),
        adelantoMonto,
        adelantoMoneda,
        adelantoDetalle: getVal("adelantoDetalle", ""),
        adelantoFecha: getVal("adelantoFecha", ""),
        adelantoMedioPago: getVal("adelantoMedioPago", ""),
        adelantoAr: Number(getVal("adelantoAr", adelantoAr)),
        pago: Number(getVal("pago", pago)),
        subtotal: Number(getVal("subtotal", subtotal)),
      };
    });
}
