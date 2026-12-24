"use client";
import CopyableTableCell from "@/app/components/ui/CopyableTableCell";
import { idViaje } from "@/lib/idViaje";
import api from "@/services/api";
import { sheetRowKey, sheetChanges, reconcileSheetRows } from "@/lib/driver-sheet-state.mjs";
import { cellText } from "@/lib/cell-clipboard.mjs";
import Button from "@/app/components/ui/Button/button";
import ColumnFilters from '../ColumnFilters';
import React, { useState, useEffect, useRef } from "react";
import { useToast } from "../Toast/Toast";


const InputCell = ({ row, field, bg = "bg-content1", onChange, disabled }) => (
  <input
    disabled={disabled}
    readOnly={row.soloLectura}
    type="number"
    className={`w-full min-h-8 h-full text-foreground text-right px-2 focus:outline-none focus:ring-2 focus:ring-focus ${bg}`}
    value={row[field] === 0 ? "" : row[field]}
    onChange={(e) => onChange(sheetRowKey(row), field, e.target.value)}
  />
);

function updateCellTitle(event) {
  const cell = event.target.closest('td, th');
  if (!cell || !event.currentTarget.contains(cell)) return;
  cell.title = cellText(cell);
}

export default function DriverTripTable({ trips = [], onSaved, onDirtyChange }) {
  // Estado local para los valores editables (tarifas, gastos extras, etc.)
  // Inicializamos con los datos de los viajes si existen, o valores vacíos
  const [data, setData] = useState([]);
  const baseline = useRef([]);
  const saving = useRef(false);
  const [filters, setFilters] = useState({});
  const filterFields = [
    { key: 'fecha', label: 'Salida', type: 'date' },
    { key: 'viaje', label: 'Origen o destino' },
    { key: 'contenedor', label: 'Carga o contenedor' },
    { key: 'camionPatente', label: 'Patente camión' },
    { key: 'semirremolquePatente', label: 'Patente semi' },
    { key: 'tipoViaje', label: 'Tipo de viaje', options: [
      { value: 'nacional', label: 'Nacional' }, { value: 'internacional', label: 'Internacional' },
    ] },
  ];
  const filteredRows = data.filter(row => Object.entries(filters).every(([key, value]) =>
    !value.trim() || (key === 'tipoViaje' ? row[key] === value : String(row[key] ?? '').toLowerCase().includes(value.trim().toLowerCase())),
  ));

  useEffect(() => {
    // Obtener cotizaciones frescas
    const savedDolar = localStorage.getItem("cotizacionDolar");
    const savedClp = localStorage.getItem("cotizacionPesoChileno");
    const dolarRate = parseFloat(savedDolar) || 1100;
    const clpRate = parseFloat(savedClp) || 1.2;

    // Mapear viajes a estructura de filas con calculos
    const orderedTrips = [...trips].sort((a, b) =>
      (b.fecha_salida || "").localeCompare(a.fecha_salida || "") ||
      (b.createdAt || "").localeCompare(a.createdAt || "") ||
      String(b._id || "").localeCompare(String(a._id || "")),
    );
    const initialData = orderedTrips.map(t => {
      const tripId = t._id || t.id;
      // Only use tenant-authorized server data, never a previous account's cache.
      const getVal = (key, defaultValue) => {
        if (t[key] !== undefined && t[key] !== null) return t[key];
        return defaultValue;
      };

      const tarifaTotalAr = parseFloat(getVal("tarifaTotalAr", 0)) || 0;
      const tarifaChoferPorcentaje = Number(getVal("tarifaChoferPorcentaje", 10));
      const tarifaChoferAr = Number(getVal("tarifaChoferAr", tarifaTotalAr * (tarifaChoferPorcentaje / 100)));

      const tarifaTotalUsd = parseFloat(getVal("tarifaTotalUsd", 0)) || 0;
      const tarifaChoferUsd = Number(getVal("tarifaChoferUsd", tarifaTotalUsd * (tarifaChoferPorcentaje / 100)));
      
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
        tarifaTotalAr,
        tarifaChoferPorcentaje,
        tarifaChoferAr,
        tarifaTotalUsd,
        tarifaChoferUsd,
        tarifaChoferUsdAr,
        estadiaCh,
        estadiaAr,
        totalChofer: Number(getVal("totalChofer", totalChofer)),
        viaticoChileno,
        peajeCh,
        devolCh,
        restoCh: Number(getVal("restoCh", restoCh)),
        viaticoArgentino,
        peajeAr,
        devolAr,
        restoAr: Number(getVal("restoAr", restoAr)),
        adelantoMonto,
        adelantoMoneda,
        adelantoDetalle: getVal("adelantoDetalle", ""),
        adelantoAr: Number(getVal("adelantoAr", adelantoAr)),
        pago: Number(getVal("pago", pago)),
        subtotal: Number(getVal("subtotal", subtotal)),
      };
    });
    const previousBaseline = baseline.current;
    setData(previous => reconcileSheetRows(previous, initialData, previousBaseline));
    baseline.current = initialData;
  }, [trips]);

  const handleChange = (id, field, value) => {
    if (saving.current) return;
    const numValue = field === "adelantoMoneda" ? 0 : (parseFloat(value) || 0);

    // Obtener cotizaciones frescas
    const savedDolar = localStorage.getItem("cotizacionDolar");
    const savedClp = localStorage.getItem("cotizacionPesoChileno");
    const dolarRate = savedDolar ? parseFloat(savedDolar) : 1100;
    const clpRate = savedClp ? parseFloat(savedClp) : 1.2;

    setData((prev) => {
      const newData = prev.map((row) => {
        if (sheetRowKey(row) !== id || row.soloLectura) return row;

        if (field === "adelantoDetalle") return { ...row, adelantoDetalle: value };
        const updatedRow = { ...row, [field]: field === "adelantoMoneda" ? value : numValue };

        // --- CALCULOS AUTOMATICOS ---

        // 1. Calculo de Tarifas
        if (field === "tarifaTotalAr" || field === "tarifaChoferPorcentaje") {
          updatedRow.tarifaChoferAr =
            updatedRow.tarifaTotalAr *
            (updatedRow.tarifaChoferPorcentaje / 100);
        }

        // CHOFER USD y CHOFER USD->AR
        if (field === "tarifaTotalUsd" || field === "tarifaChoferPorcentaje") {
          updatedRow.tarifaChoferUsd =
            updatedRow.tarifaTotalUsd *
            (updatedRow.tarifaChoferPorcentaje / 100);
          
          if (field !== "tarifaChoferUsdAr") {
            updatedRow.tarifaChoferUsdAr = updatedRow.tarifaChoferUsd * dolarRate;
          }
        }

        if (field === "tarifaChoferUsdAr") {
          updatedRow.tarifaChoferUsdAr = numValue;
        }

        // 2. Total Chofer (ARS) = CHOFER(AR) + CHOFER(USD->AR) + (ESTADIA CH * clpRate) + ESTADIA AR
        updatedRow.totalChofer =
          (updatedRow.tarifaChoferAr || 0) +
          (updatedRow.tarifaChoferUsdAr || 0) +
          ((updatedRow.estadiaCh || 0) * clpRate) +
          (updatedRow.estadiaAr || 0);

        // 3. Resto Viaticos (Asignado - Gastos - Devoluciones)
        updatedRow.restoCh =
          (updatedRow.viaticoChileno || 0) -
          (updatedRow.peajeCh || 0) -
          (updatedRow.devolCh || 0);

        updatedRow.restoAr =
          (updatedRow.viaticoArgentino || 0) -
          (updatedRow.peajeAr || 0) -
          (updatedRow.devolAr || 0);

        // 4. Adelantos
        const adelantoMonto = field === "adelantoMonto" ? numValue : (updatedRow.adelantoMonto || 0);
        const adelantoMoneda = field === "adelantoMoneda" ? value : (updatedRow.adelantoMoneda || "ARS");
        updatedRow.adelantoMonto = adelantoMonto;
        updatedRow.adelantoMoneda = adelantoMoneda;

        let adelantoAr = 0;
        if (updatedRow.adelantoMoneda === "ARS") {
          adelantoAr = updatedRow.adelantoMonto;
        } else if (updatedRow.adelantoMoneda === "CLP") {
          adelantoAr = updatedRow.adelantoMonto * clpRate;
        } else if (updatedRow.adelantoMoneda === "USD") {
          adelantoAr = updatedRow.adelantoMonto * dolarRate;
        }
        updatedRow.adelantoAr = adelantoAr;

        // 5. Subtotal (Saldo Final en ARS antes de adelantos)
        updatedRow.subtotal =
          updatedRow.totalChofer -
          (updatedRow.restoCh * clpRate) -
          updatedRow.restoAr;

        // 6. Pago (Neto a pagar = Subtotal - Adelantos)
        updatedRow.pago = updatedRow.subtotal - updatedRow.adelantoAr;

        return updatedRow;
      });

      return newData;
    });
  };

  const renderInput = (row, field, bg) => (
    <InputCell row={row} field={field} bg={bg} onChange={handleChange} disabled={savingPlanilla} />
  );

  const toast = useToast();
  const [savingPlanilla, setSavingPlanilla] = useState(false);

  const originals = new Map(baseline.current.map(row => [sheetRowKey(row), row]));
  const hasChanges = data.some(row => Object.keys(sheetChanges(row, originals.get(sheetRowKey(row)))).length > 0);
  useEffect(() => { onDirtyChange?.(hasChanges); }, [hasChanges, onDirtyChange]);
  useEffect(() => {
    if (!hasChanges) return;
    const warnBeforeLeaving = event => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warnBeforeLeaving);
    return () => window.removeEventListener('beforeunload', warnBeforeLeaving);
  }, [hasChanges]);

  const handleSaveAll = async () => {
    if (saving.current) return;
    const originals = new Map(baseline.current.map(row => [sheetRowKey(row), row]));
    const changes = data.map(row => ({ row, payload: sheetChanges(row, originals.get(sheetRowKey(row))) }))
      .filter(({ payload }) => Object.keys(payload).length);
    if (!changes.length) { toast.success("No hay cambios pendientes en la planilla."); return; }
    saving.current = true;
    setSavingPlanilla(true);
    const saved = [];
    const errors = [];
    try {
      for (const { row, payload } of changes) {
        try {
          const scope = row.tipoViaje === "internacional" ? "internacionales" : "nacionales";
          const trip = await api.patch(`/viajes/${scope}/${row.id}`, payload);
          saved.push({ ...trip, tipoViaje: row.tipoViaje });
          baseline.current = baseline.current.map(original => sheetRowKey(original) === sheetRowKey(row) ? { ...original, ...payload } : original);
        } catch (error) { errors.push(`${row.codigoViaje || row.id}: ${error.message}`); }
      }
      if (saved.length) onSaved?.(saved);
      if (errors.length) throw new Error(errors.join(' · '));
      toast.success("Planilla guardada en el servidor correctamente");
    } catch (err) {
      toast.error("Error al guardar la planilla: " + err.message + ". Los cambios pendientes se conservan para reintentar.");
    } finally {
      saving.current = false;
      setSavingPlanilla(false);
    }
  };

  return (
    <div className="space-y-4">


      <div className="mb-2 flex justify-end">
        <ColumnFilters fields={filterFields} values={filters} onChange={setFilters} />
      </div>
      <div className="table-frame bg-content1 text-foreground">
      <table onMouseOver={updateCellTitle} onFocus={updateCellTitle} onInput={updateCellTitle} onChange={updateCellTitle} className="min-w-full text-xs border-collapse [&_th]:border-divider [&_td]:border-divider dark:[color-scheme:dark]">
        <thead>
          {/* Fila 1 */}
          <tr className="bg-content2 text-center font-bold border-b border-divider text-[10px] md:text-xs">
            <th className="border p-1 bg-cyan-300 text-slate-900 dark:bg-cyan-950 dark:text-cyan-100" rowSpan={3}>
              ID
            </th>
            <th className="border p-1 bg-cyan-300 text-slate-900 dark:bg-cyan-950 dark:text-cyan-100" rowSpan={3}>
              FECHA
            </th>
            <th className="border p-1 bg-cyan-300 text-slate-900 dark:bg-cyan-950 dark:text-cyan-100" rowSpan={3}>
              VIAJE
            </th>
            <th className="border p-1 bg-cyan-300 text-slate-900 dark:bg-cyan-950 dark:text-cyan-100" rowSpan={3}>
              CONTENEDOR N° O CARGA
            </th>
            <th className="border p-1" rowSpan={3}>PATENTE CAMIÓN</th>
            <th className="border p-1" rowSpan={3}>PATENTE SEMI</th>
            <th className="border p-1 bg-orange-400 text-slate-900 dark:bg-orange-950 dark:text-orange-100" colSpan={9}>
              TARIFA
            </th>
            <th className="border p-1 bg-green-400 text-slate-900 dark:bg-green-950 dark:text-green-100" colSpan={8}>
              VIATICOS
            </th>
            <th className="border p-1 bg-purple-600 text-white dark:bg-purple-950 dark:text-purple-100" rowSpan={3}>
              ADELANTOS
            </th>
            <th className="border p-1 bg-purple-600 text-white dark:bg-purple-950 dark:text-purple-100" rowSpan={3}>DETALLE DEL ADELANTO</th>
            <th className="border p-1 bg-emerald-600 text-white dark:bg-emerald-950 dark:text-emerald-100" rowSpan={3}>
              PAGO (ARS)
            </th>
            <th className="border p-1 bg-yellow-300 text-slate-900 dark:bg-yellow-950 dark:text-yellow-100" rowSpan={3}>
              SUBTOTALES
            </th>
          </tr>
          {/* Fila 2 */}
          <tr className="bg-content2/50 text-center font-semibold border-b border-divider text-[10px] md:text-xs">
            {/* Tarifa Subheaders */}
            <th className="border p-1 bg-orange-300 text-slate-900 dark:bg-orange-950 dark:text-orange-100">CHOFER</th>
            <th className="border p-1 bg-orange-300 text-slate-900 dark:bg-orange-950 dark:text-orange-100">TOTAL(AR)</th>
            <th className="border p-1 bg-orange-300 text-slate-900 dark:bg-orange-950 dark:text-orange-100">CHOFER (AR)</th>
            <th className="border p-1 bg-orange-300 text-slate-900 dark:bg-orange-950 dark:text-orange-100">TOTAL(USD)</th>
            <th className="border p-1 bg-orange-300 text-slate-900 dark:bg-orange-950 dark:text-orange-100">CHOFER(USD)</th>
            <th className="border p-1 bg-orange-300 text-slate-900 dark:bg-orange-950 dark:text-orange-100">CHOFER (USD → AR)</th>
            <th className="border p-1 bg-orange-300 text-slate-900 dark:bg-orange-950 dark:text-orange-100" colSpan={2}>
              ESTADIA
            </th>
            <th className="border border-divider p-1 bg-slate-600 text-white dark:bg-slate-800 dark:text-slate-100">
              TOTAL CHOFER
            </th>

            {/* Viaticos Subheaders */}
            <th className="border p-1 bg-green-300 text-slate-900 dark:bg-green-950 dark:text-green-100">CHILENO</th>
            <th className="border p-1 bg-green-300 text-slate-900 dark:bg-green-950 dark:text-green-100">PEAJE CH</th>
            <th className="border p-1 bg-green-300 text-slate-900 dark:bg-green-950 dark:text-green-100">DEVOL CH</th>
            <th className="border border-divider p-1 bg-slate-600 text-white dark:bg-slate-800 dark:text-slate-100">
              RESTO CH
            </th>
            <th className="border p-1 bg-green-300 text-slate-900 dark:bg-green-950 dark:text-green-100">ARGENTINO</th>
            <th className="border p-1 bg-green-300 text-slate-900 dark:bg-green-950 dark:text-green-100">PEAJE AR</th>
            <th className="border p-1 bg-green-300 text-slate-900 dark:bg-green-950 dark:text-green-100">DEVOL AR</th>
            <th className="border border-divider p-1 bg-slate-600 text-white dark:bg-slate-800 dark:text-slate-100">
              RESTO AR
            </th>
          </tr>
          {/* Fila 3 */}
          <tr className="bg-content2/50 text-center font-semibold border-b border-divider text-[10px] md:text-xs">
            <th className="border p-1 bg-orange-200 text-slate-900 dark:bg-orange-950 dark:text-orange-100">%</th>
            {/* Placeholder alignment */}
            <th className="border p-1 bg-orange-200 text-slate-900 dark:bg-orange-950 dark:text-orange-100"></th>
            <th className="border p-1 bg-orange-200 text-slate-900 dark:bg-orange-950 dark:text-orange-100"></th>
            <th className="border p-1 bg-orange-200 text-slate-900 dark:bg-orange-950 dark:text-orange-100"></th>
            <th className="border p-1 bg-orange-200 text-slate-900 dark:bg-orange-950 dark:text-orange-100"></th>
            <th className="border p-1 bg-orange-200 text-slate-900 dark:bg-orange-950 dark:text-orange-100"></th>
            <th className="border p-1 bg-orange-200 text-slate-900 dark:bg-orange-950 dark:text-orange-100">CH</th>
            <th className="border p-1 bg-orange-200 text-slate-900 dark:bg-orange-950 dark:text-orange-100">AR</th>
            <th className="border border-divider p-1 bg-content2"></th>

            {/* Viaticos row 3 empty placeholders */}
            <th className="border p-1 bg-green-200 text-slate-900 dark:bg-green-950 dark:text-green-100"></th>
            <th className="border p-1 bg-green-200 text-slate-900 dark:bg-green-950 dark:text-green-100"></th>
            <th className="border p-1 bg-green-200 text-slate-900 dark:bg-green-950 dark:text-green-100"></th>
            <th className="border border-divider p-1 bg-content2"></th>
            <th className="border p-1 bg-green-200 text-slate-900 dark:bg-green-950 dark:text-green-100"></th>
            <th className="border p-1 bg-green-200 text-slate-900 dark:bg-green-950 dark:text-green-100"></th>
            <th className="border p-1 bg-green-200 text-slate-900 dark:bg-green-950 dark:text-green-100"></th>
            <th className="border border-divider p-1 bg-content2"></th>
          </tr>
        </thead>
        <tbody>
          {filteredRows.map((row) => (
            <tr key={sheetRowKey(row)} className="hover:bg-content2/50">
              <td className="border px-2 py-1 text-center">{idViaje(row.numeroOperativo, row.tipoViaje, row.codigoViaje)}</td>
              <CopyableTableCell className="border px-2 py-1 text-center whitespace-nowrap">
                {row.fecha}
              </CopyableTableCell>
              <CopyableTableCell className="border px-2 py-1 text-left whitespace-normal break-words max-w-[150px]">
                <span className="block">{row.viaje}</span>{"\n"}
                {row.proveedor && <span className="block text-xs text-default-500">{row.proveedor}</span>}
              </CopyableTableCell>
              <CopyableTableCell className="border px-2 py-1 text-left">{row.contenedor}</CopyableTableCell>
              <td className="border px-2 py-1">{row.camionPatente || "—"}</td>
              <td className="border px-2 py-1">{row.semirremolquePatente || "—"}</td>

              {/* TARIFA */}
              <td className="border p-0">
                {renderInput(row, "tarifaChoferPorcentaje")}
              </td>
              <td className="border p-0">
                {renderInput(row, "tarifaTotalAr")}
              </td>
              <td className="border px-2 py-1 text-right tabular-nums">
                {row.tarifaChoferAr.toLocaleString("es-AR", { maximumFractionDigits: 2 })}
              </td>
              <td className="border p-0">
                {renderInput(row, "tarifaTotalUsd")}
              </td>
              <td className="border p-0">
                {renderInput(row, "tarifaChoferUsd")}
              </td>
              <td className="border p-0">
                {renderInput(row, "tarifaChoferUsdAr")}
              </td>
              <td className="border p-0">
                {renderInput(row, "estadiaCh")}
              </td>
              <td className="border p-0">
                {renderInput(row, "estadiaAr")}
              </td>
              <td className="border px-2 py-1 text-right font-bold bg-content2">
                {row.totalChofer.toLocaleString()}
              </td>

              {/* VIATICOS CHILE */}
              <td className="border p-0">
                {renderInput(row, "viaticoChileno")}
              </td>
              <td className="border p-0">
                {renderInput(row, "peajeCh")}
              </td>
              <td className="border p-0">
                {renderInput(row, "devolCh")}
              </td>
              <td className="border px-2 py-1 text-right font-bold bg-content2">
                {row.restoCh.toLocaleString()}
              </td>

              {/* VIATICOS ARG */}
              <td className="border p-0">
                {renderInput(row, "viaticoArgentino")}
              </td>
              <td className="border p-0">
                {renderInput(row, "peajeAr")}
              </td>
              <td className="border p-0">
                {renderInput(row, "devolAr")}
              </td>
              <td className="border px-2 py-1 text-right font-bold bg-content2">
                {row.restoAr.toLocaleString()}
              </td>

              {/* ADELANTOS */}
              <td className="border p-0 min-w-[130px]">
                <div className="flex items-center h-full bg-content1">
                  <input
                    disabled={savingPlanilla}
                    readOnly={row.soloLectura}
                    type="number"
                    className="w-full h-full text-right px-1 focus:outline-none bg-transparent text-foreground"
                    value={row.adelantoMonto === 0 ? "" : row.adelantoMonto}
                    onChange={(e) => handleChange(sheetRowKey(row), "adelantoMonto", e.target.value)}
                    placeholder="0"
                  />
                  <select
                    disabled={row.soloLectura || savingPlanilla}
                    className="bg-content2 text-[10px] text-foreground border-l border-divider px-1 h-full outline-none cursor-pointer font-bold"
                    value={row.adelantoMoneda || "ARS"}
                    onChange={(e) => handleChange(sheetRowKey(row), "adelantoMoneda", e.target.value)}
                  >
                    <option value="ARS">ARS</option>
                    <option value="CLP">CLP</option>
                    <option value="USD">USD</option>
                  </select>
                </div>
              </td>

              <td className="border p-0 min-w-[220px]">
                <textarea aria-label={`Detalle del adelanto ${row.codigoViaje || row.id}`} rows={2} maxLength={1000}
                  disabled={savingPlanilla} readOnly={row.soloLectura}
                  className="w-full min-h-12 resize-y bg-content1 px-2 py-1 text-foreground focus:outline-none focus:ring-2 focus:ring-focus"
                  value={row.adelantoDetalle} onChange={event => handleChange(sheetRowKey(row), "adelantoDetalle", event.target.value)} />
              </td>

              {/* PAGO (Highlight calculated final payment) */}
              <td className="border px-2 py-1 text-right font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                {row.pago.toLocaleString()}
              </td>

              {/* SUBTOTALES */}
              <td className="border px-2 py-1 text-right font-bold bg-yellow-500/15">
                {row.subtotal.toLocaleString()}
              </td>
            </tr>
          ))}
          {/* TOTALES GENERALES */}
          <tr className="font-bold bg-content2 text-[10px] md:text-xs">
            <td colSpan={6} className="border p-2 text-right">
              TOTALES
            </td>
            {/* % */}
            <td className="border p-1"></td>
            {/* TARIFA */}
            <td className="border p-1 text-right">
              {data
                .reduce((a, b) => a + (b.tarifaTotalAr || 0), 0)
                .toLocaleString()}
            </td>
            <td className="border p-1 text-right tabular-nums">
              {data.reduce((sum, row) => sum + row.tarifaChoferAr, 0).toLocaleString("es-AR", { maximumFractionDigits: 2 })}
            </td>
            {/* TOTAL(USD) */}
            <td className="border p-1 text-right">
              {data
                .reduce((a, b) => a + (b.tarifaTotalUsd || 0), 0)
                .toLocaleString()}
            </td>
            <td className="border p-1 text-right">
              {data
                .reduce((a, b) => a + (b.tarifaChoferUsd || 0), 0)
                .toLocaleString()}
            </td>
            <td className="border p-1 text-right">
              {data
                .reduce((a, b) => a + (b.tarifaChoferUsdAr || 0), 0)
                .toLocaleString()}
            </td>
            <td className="border p-1 text-right">
              {data
                .reduce((a, b) => a + (b.estadiaCh || 0), 0)
                .toLocaleString()}
            </td>
            <td className="border p-1 text-right">
              {data
                .reduce((a, b) => a + (b.estadiaAr || 0), 0)
                .toLocaleString()}
            </td>
            <td className="border p-1 text-right bg-content2">
              {data
                .reduce((a, b) => a + (b.totalChofer || 0), 0)
                .toLocaleString()}
            </td>

            {/* VIATICOS */}
            <td className="border p-1 text-right">
              {data
                .reduce((a, b) => a + (b.viaticoChileno || 0), 0)
                .toLocaleString()}
            </td>
            <td className="border p-1 text-right">
              {data.reduce((a, b) => a + (b.peajeCh || 0), 0).toLocaleString()}
            </td>
            <td className="border p-1 text-right">
              {data.reduce((a, b) => a + (b.devolCh || 0), 0).toLocaleString()}
            </td>
            <td className="border p-1 text-right bg-content2">
              {data.reduce((a, b) => a + (b.restoCh || 0), 0).toLocaleString()}
            </td>
            <td className="border p-1 text-right">
              {data
                .reduce((a, b) => a + (b.viaticoArgentino || 0), 0)
                .toLocaleString()}
            </td>
            <td className="border p-1 text-right">
              {data.reduce((a, b) => a + (b.peajeAr || 0), 0).toLocaleString()}
            </td>
            <td className="border p-1 text-right">
              {data.reduce((a, b) => a + (b.devolAr || 0), 0).toLocaleString()}
            </td>
            <td className="border p-1 text-right bg-content2">
              {data.reduce((a, b) => a + (b.restoAr || 0), 0).toLocaleString()}
            </td>

            {/* ADELANTOS */}
            <td className="border p-1 text-right bg-purple-500/10 text-purple-600 dark:text-purple-400">
              {data
                .reduce((a, b) => a + (b.adelantoAr || 0), 0)
                .toLocaleString()}
            </td>

            <td className="border p-1" />

            {/* PAGO TOTAL HIGHLIGHTED */}
            <td className="border p-2 text-right bg-emerald-600 text-white font-extrabold text-xs shadow-inner uppercase tracking-wide">
              $ {data
                .reduce((a, b) => a + (b.pago || 0), 0)
                .toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </td>

            {/* SUBTOTAL */}
            <td className="border p-1 text-right bg-yellow-500/20">
              {data
                .reduce((a, b) => a + (b.subtotal || 0), 0)
                .toLocaleString()}
            </td>
          </tr>
        </tbody>
      </table>
       <div className="flex flex-wrap items-center justify-end gap-3 m-4">
        {hasChanges && <p role="status" className="text-sm text-warning">Hay cambios sin guardar en la planilla.</p>}
        <Button native
          onClick={handleSaveAll}
          disabled={savingPlanilla || data.every(row => row.soloLectura)}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition disabled:opacity-50 text-sm shadow flex items-center gap-2"
        >
          {savingPlanilla ? "Guardando..." : "Guardar Planilla"}
        </Button>
      </div>
    </div>
  </div>
  );
}
