"use client";
import { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { Fragment } from 'react';
import { Link2, Save, Unlink } from 'lucide-react';
import api from '@/services/api';
import { useAuth } from '@/app/contexts/AuthContext';
import { idViaje } from '@/lib/idViaje';
import { formatTableAmount } from '@/lib/table-amounts.mjs';
import { driverSheetRows } from '@/lib/driver-sheet-rows.mjs';
import { driverJourneys, journeyTotals, editJourneyExpense } from '@/lib/driver-journeys.mjs';
import { convertDriverRow, editDriverRow } from '@/lib/driver-sheet-calculations.mjs';
import { sheetChanges, sheetRowKey, reconcileSheetRows } from '@/lib/driver-sheet-state.mjs';
import { cellText } from '@/lib/cell-clipboard.mjs';
import Button from '../Button/button';
import ColumnFilters from '../ColumnFilters';
import CopyableTableCell from '../CopyableTableCell';
import LoadingSection from '../LoadingSection';
import { useToast } from '../Toast/Toast';

const PairDialog = dynamic(() => import('./DriverJourneyPairDialog'), { loading: () => <LoadingSection variant="form" /> });
const money = value => formatTableAmount(value, 'ARS');
const tripCode = leg => idViaje(leg.numeroOperativo, leg.tipoViaje, leg.codigoViaje);
const reference = leg => ({ tipo: leg.tipoViaje, id: leg.id, version: leg.updatedAt });
const filterFields = [{ key: 'fecha', label: 'Fecha de viaje', type: 'date' }, { key: 'viaje', label: 'Recorrido' }, { key: 'contenedor', label: 'Contenedor o carga' }];

export default function DriverTripTable({ trips = [], choferId, mes, onSaved, onDirtyChange }) {
  const [data, setData] = useState([]), [rates, setRates] = useState(null), [ratesError, setRatesError] = useState('');
  const [filters, setFilters] = useState({}), [pairing, setPairing] = useState(false);
  const [busy, setBusy] = useState(false);
  const baseline = useRef([]), saving = useRef(false);
  const toast = useToast();
  const { permisos, perfil } = useAuth();
  const canLinkTrips = perfil !== 'chofer' && permisos.includes('choferes') && permisos.includes('vincular-viajes');
  useEffect(() => {
    let active = true, request = 0;
    const load = async () => {
      if (saving.current) return;
      const current = ++request;
      try {
        const saved = await api.get('/usuarios/empresa/cotizaciones');
        if (!active || current !== request || saving.current) return;
        setRates(saved.USD > 0 && saved.CLP > 0 ? saved : null);
        setRatesError(saved.USD > 0 && saved.CLP > 0 ? '' : 'Guardá las cotizaciones de USD y CLP en Choferes para convertir los importes.');
      } catch (error) { if (active && current === request) { setRates(null); setRatesError(error.message); } }
    };
    load(); window.addEventListener('focus', load); window.addEventListener('exchange-rates-changed', load);
    return () => { active = false; window.removeEventListener('focus', load); window.removeEventListener('exchange-rates-changed', load); };
  }, []);
  useEffect(() => {
    const incoming = driverSheetRows(trips, rates), previousBaseline = baseline.current;
    setData(previous => reconcileSheetRows(previous, incoming, previousBaseline).map(row => convertDriverRow(row, rates)));
    baseline.current = incoming;
  }, [trips, rates]);
  const originals = new Map(baseline.current.map(row => [sheetRowKey(row), row]));
  const hasChanges = data.some(row => Object.keys(sheetChanges(row, originals.get(sheetRowKey(row)))).length);
  useEffect(() => { onDirtyChange?.(hasChanges); }, [hasChanges, onDirtyChange]);
  useEffect(() => {
    if (!hasChanges) return;
    const warn = event => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hasChanges]);
  const journeys = useMemo(() => driverJourneys(data), [data]);
  const visible = journeys.filter(journey => journey.legs.some(leg => Object.entries(filters).every(([key, value]) => !value.trim() || String(leg[key] || '').toLowerCase().includes(value.trim().toLowerCase()))));
  const eligible = data.filter(leg => !leg.soloLectura && !leg.recorridoChoferId);
  const monthly = journeyTotals(data);
  const root = `/planillas-chofer/chofer/${encodeURIComponent(choferId || '')}/recorridos`;
  const receive = saved => {
    const normalized = driverSheetRows(saved, rates), byKey = new Map(normalized.map(row => [sheetRowKey(row), row]));
    baseline.current = baseline.current.map(row => byKey.get(sheetRowKey(row)) || row);
    setData(previous => previous.map(row => byKey.has(sheetRowKey(row)) ? convertDriverRow(byKey.get(sheetRowKey(row)), rates) : row));
    onSaved?.(saved);
  };
  async function saveLegs(legs) {
    const originalRows = new Map(baseline.current.map(row => [sheetRowKey(row), row]));
    const entries = legs.map(leg => ({ leg, cambios: sheetChanges(leg, originalRows.get(sheetRowKey(leg))) }));
    if (!entries.some(entry => Object.keys(entry.cambios).length)) return;
    if (legs[0].recorridoChoferId) {
      if (legs.length !== 2) throw new Error('Falta un viaje del recorrido. Actualizá la planilla.');
      const saved = await api.patch(`${root}/${legs[0].recorridoChoferId}`, { viajes: entries.map(({ leg, cambios }) => ({ ...reference(leg), cambios })) });
      receive(saved);
    } else {
      const leg = legs[0];
      const scope = leg.tipoViaje === 'internacional' ? 'internacionales' : 'nacionales';
      const saved = await api.patch(`/viajes/${scope}/${leg.id}`, entries[0].cambios);
      receive([{ ...saved, tipoViaje: leg.tipoViaje }]);
    }
  }
  async function saveAll() {
    if (saving.current) return;
    saving.current = true; setBusy(true);
    const errors = [];
    try {
      for (const journey of journeys) { try { await saveLegs(journey.legs); } catch (error) { errors.push(error.message); } }
      if (errors.length) throw new Error(errors.join(' · '));
      toast.success('Planilla guardada en el servidor.');
    } catch (error) { toast.error(error.message); }
    finally { saving.current = false; setBusy(false); }
  }
  async function pair(legs) {
    const saved = await api.post(root, { ida: reference(legs[0]), vuelta: reference(legs[1]) });
    receive(saved); toast.success('Ida y vuelta vinculadas. Los importes existentes se conservaron.');
  }
  async function separate(journey) {
    if (busy) return;
    setBusy(true);
    try { receive(await api.post(`${root}/${journey.groupId}/separar`, {})); toast.success('Los viajes se muestran por separado.'); }
    catch (error) { toast.error(error.message); }
    finally { setBusy(false); }
  }
  const inputClass = 'w-full min-h-9 bg-transparent px-2 py-1 text-right text-foreground focus:outline-none focus:ring-2 focus:ring-focus';
  const canChange = () => {
    if (saving.current) return false;
    if (!rates) { toast.error('Guardá primero las cotizaciones de la empresa.'); return false; }
    return true;
  };
  function changeLeg(key, field, value) {
    if (!canChange()) return;
    setData(previous => previous.map(row => sheetRowKey(row) === key ? editDriverRow(row, field, value, rates) : row));
  }
  function changeShared(key, field, value) {
    if (field !== 'adelantoDetalle' && !canChange()) return;
    if (saving.current) return;
    setData(previous => {
      const journey = driverJourneys(previous).find(row => row.key === key);
      if (!journey) return previous;
      const changed = new Map(editJourneyExpense(journey.legs, field, value, rates).map(leg => [sheetRowKey(leg), leg]));
      return previous.map(row => changed.get(sheetRowKey(row)) || row);
    });
  }
  const legInput = (leg, field) => <input type="number" step="any" disabled={busy} readOnly={leg.soloLectura} className={inputClass} aria-label={`${field} ${tripCode(leg)}`} value={leg[field] === 0 ? '' : leg[field] ?? ''} onChange={event => changeLeg(sheetRowKey(leg), field, event.target.value)} />;
  const sharedInput = (journey, totals, field) => <input type="number" step="any" disabled={busy} readOnly={journey.legs.some(leg => leg.soloLectura)} className={inputClass} aria-label={`${field} del recorrido ${journey.legs.map(tripCode).join(' y ')}`} value={totals[field] === 0 ? '' : totals[field] ?? ''} onChange={event => changeShared(journey.key, field, event.target.value)} />;
  function title(event) { const cell = event.target.closest('td, th'); if (cell && event.currentTarget.contains(cell)) cell.title = cellText(cell); }
  return <div className="space-y-4">
    <div className={`w-fit max-w-full rounded-xl px-5 py-3 ${monthly.pago < 0 ? 'bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-100' : 'bg-emerald-700 text-white'}`}>
      <p className="text-sm font-semibold">Neto a cobrar en mes {/^\d{4}-\d{2}$/.test(mes || '') ? new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${mes}-01T12:00:00Z`)) : 'seleccionado'}</p>
      <p className="mt-1 text-3xl font-extrabold tabular-nums">{money(monthly.pago)}</p>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-default-500">{journeys.length} recorrido(s) · {data.length} viaje(s). Editá directamente las celdas y guardá la planilla.</p>
      <div className="flex flex-wrap gap-2"><ColumnFilters fields={filterFields} values={filters} onChange={setFilters} />
        {canLinkTrips && <Button native type="button" disabled={busy || hasChanges || eligible.length < 2 || !choferId} title={hasChanges ? 'Guardá los cambios antes de vincular los viajes' : 'Elegir la ida y la vuelta'} onClick={() => setPairing(true)} className="inline-flex items-center gap-2 rounded-lg border border-divider px-3 py-2 text-primary"><Link2 size={16} />Vincular ida y vuelta</Button>}
        <Button native type="button" disabled={busy || !hasChanges || !rates} onClick={saveAll} className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-primary-foreground"><Save size={16} />{busy ? 'Guardando…' : 'Guardar planilla'}</Button>
      </div>
    </div>
    {ratesError && <p role="alert" className="text-sm text-danger">{ratesError}</p>}
    {hasChanges && <p role="status" className="text-sm text-warning">Hay cambios sin guardar en la planilla.</p>}
    <div className="table-frame trip-table-frame bg-content1 text-foreground"><table onMouseOver={title} onFocus={title} className="min-w-full border-collapse text-xs [&_th]:border-divider [&_td]:border-divider dark:[color-scheme:dark]">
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
            <th className="border p-1 bg-green-400 text-slate-900 dark:bg-green-950 dark:text-green-100" colSpan={9}>
              VIATICOS
            </th>
            <th className="border p-1 bg-purple-600 text-white dark:bg-purple-950 dark:text-purple-100" rowSpan={3}>
              ADELANTOS
            </th>
            <th className="border p-1 bg-purple-600 text-white dark:bg-purple-950 dark:text-purple-100" rowSpan={3}>DETALLE DEL ADELANTO</th>
            <th className="border p-1 bg-emerald-600 text-white dark:bg-emerald-950 dark:text-emerald-100" rowSpan={3}>
              A COBRAR (ARS)
            </th>
            <th className="border p-1 bg-yellow-300 text-slate-900 dark:bg-yellow-950 dark:text-yellow-100" rowSpan={3}>
              SUBTOTALES
            </th>
            <th className="border p-1 bg-content2 text-foreground" rowSpan={3}>RECORRIDO</th>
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
            <th className="border border-divider p-1 bg-slate-600 text-white dark:bg-slate-800 dark:text-slate-100">RESTO CH (ARS)</th>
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
            <th className="border border-divider p-1 bg-content2"></th>
            <th className="border p-1 bg-green-200 text-slate-900 dark:bg-green-950 dark:text-green-100"></th>
            <th className="border p-1 bg-green-200 text-slate-900 dark:bg-green-950 dark:text-green-100"></th>
            <th className="border p-1 bg-green-200 text-slate-900 dark:bg-green-950 dark:text-green-100"></th>
            <th className="border border-divider p-1 bg-content2"></th>
          </tr>
        </thead>
      <tbody>{visible.map(journey => {
        const totals = journeyTotals(journey.legs), span = journey.legs.length, readOnly = journey.legs.some(leg => leg.soloLectura);
        return <Fragment key={journey.key}>{journey.legs.map((leg, index) => <tr key={sheetRowKey(leg)} className={`${index === 0 ? 'border-t-2 border-primary/30' : ''} hover:bg-content2/40`}>
          <td className="border px-2 py-2 text-center"><p className="font-semibold">{tripCode(leg)}</p>{span === 2 && <span className="mt-1 inline-block rounded bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">{index === 0 ? 'IDA' : 'VUELTA'}</span>}</td>
          <CopyableTableCell className="border px-2 py-2 whitespace-nowrap">{leg.fecha || '—'}</CopyableTableCell>
          <CopyableTableCell className="min-w-44 max-w-64 border px-2 py-2 whitespace-normal"><span className="block">{leg.viaje}</span>{leg.proveedor && <span className="mt-1 block text-[10px] text-default-500">{leg.proveedor}</span>}</CopyableTableCell>
          <CopyableTableCell className="border px-2 py-2">{leg.contenedor || '—'}</CopyableTableCell>
          <td className="border px-2 py-2">{leg.camionPatente || '—'}</td><td className="border px-2 py-2">{leg.semirremolquePatente || '—'}</td>
          <td className="min-w-16 border p-0">{legInput(leg, 'tarifaChoferPorcentaje')}</td>
          <td className="min-w-28 border p-0">{legInput(leg, 'montoViajeChoferAr')}</td>
          <td className="border px-2 py-2 text-right tabular-nums">{leg.tarifaChoferAr.toLocaleString('es-AR', { maximumFractionDigits: 2 })}</td>
          <td className="min-w-24 border p-0">{legInput(leg, 'montoViajeChoferUsd')}</td>
          <td className="min-w-24 border p-0">{legInput(leg, 'tarifaChoferUsd')}</td>
          <td className="border bg-content2 px-2 py-2 text-right tabular-nums">{leg.tarifaChoferUsdAr.toLocaleString('es-AR', { maximumFractionDigits: 2 })}</td>
          <td className="min-w-24 border p-0">{legInput(leg, 'estadiaCh')}</td><td className="min-w-24 border p-0">{legInput(leg, 'estadiaAr')}</td>
          {index === 0 && <>
            <td rowSpan={span} className="border bg-content2 px-3 py-2 text-right font-bold tabular-nums"><p className="text-base">{money(totals.totalChofer)}</p>{span === 2 && <p className="mt-1 text-[10px] font-normal text-default-500">IDA + VUELTA</p>}</td>
            {['viaticoChileno', 'peajeCh', 'devolCh'].map(field => <td key={field} rowSpan={span} className="min-w-24 border p-0">{sharedInput(journey, totals, field)}</td>)}
            <td rowSpan={span} className="border bg-content2 px-2 py-2 text-right font-bold tabular-nums">{totals.restoCh.toLocaleString('es-AR')}</td>
            <td rowSpan={span} className="border bg-content2 px-2 py-2 text-right font-bold tabular-nums">{money(totals.restoChAr)}</td>
            {['viaticoArgentino', 'peajeAr', 'devolAr'].map(field => <td key={field} rowSpan={span} className="min-w-24 border p-0">{sharedInput(journey, totals, field)}</td>)}
            <td rowSpan={span} className="border bg-content2 px-2 py-2 text-right font-bold tabular-nums">{money(totals.restoAr)}</td>
            <td rowSpan={span} className="min-w-36 border p-0"><div className="flex items-center">{sharedInput(journey, totals, 'adelantoMonto')}<select disabled={busy || readOnly} aria-label="Moneda del adelanto" className="h-9 border-l border-divider bg-content2 text-[10px] font-semibold" value={totals.adelantoMoneda} onChange={event => changeShared(journey.key, 'adelantoMoneda', event.target.value)}>{['ARS', 'USD', 'CLP'].map(currency => <option key={currency}>{currency}</option>)}</select></div></td>
            <td rowSpan={span} className="min-w-52 border p-0"><textarea rows={2} maxLength={1000} disabled={busy} readOnly={readOnly} aria-label="Detalle del adelanto del recorrido" className="min-h-16 w-full resize-y bg-transparent px-2 py-2 text-foreground focus:outline-none focus:ring-2 focus:ring-focus" value={totals.adelantoDetalle} onChange={event => changeShared(journey.key, 'adelantoDetalle', event.target.value)} /></td>
            <td rowSpan={span} className={`border px-4 py-3 ${totals.pago < 0 ? 'bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-100' : 'bg-emerald-700 text-white'}`}><p className="text-[10px] font-semibold uppercase">{totals.pago < 0 ? 'Saldo' : 'A cobrar'}</p><p className="mt-1 whitespace-nowrap text-xl font-extrabold tabular-nums">{money(totals.pago)}</p></td>
            <td rowSpan={span} className="border bg-yellow-500/15 px-2 py-2 text-right font-bold tabular-nums">{money(totals.subtotal)}</td>
            <td rowSpan={span} className="border px-2 py-2 text-center">{journey.groupId && canLinkTrips ? <Button native type="button" disabled={busy || readOnly || hasChanges} title="Mostrar la ida y la vuelta por separado" onClick={() => separate(journey)} className="inline-flex items-center gap-1 rounded px-2 py-2 text-primary"><Unlink size={14} />Separar</Button> : <span className="text-[10px] text-default-500">{journey.groupId ? 'Ida y vuelta' : 'Sin vincular'}</span>}</td>
          </>}
        </tr>)}</Fragment>;
      })}{!visible.length && <tr><td colSpan={29} className="p-8 text-center text-default-500">No hay viajes para los filtros seleccionados.</td></tr>}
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
                .reduce((a, b) => a + (b.montoViajeChoferAr || 0), 0)
                .toLocaleString()}
            </td>
            <td className="border p-1 text-right tabular-nums">
              {data.reduce((sum, row) => sum + row.tarifaChoferAr, 0).toLocaleString("es-AR", { maximumFractionDigits: 2 })}
            </td>
            {/* TOTAL(USD) */}
            <td className="border p-1 text-right">
              {data
                .reduce((a, b) => a + (b.montoViajeChoferUsd || 0), 0)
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
            <td className="border p-1 text-right tabular-nums bg-content2">
              {data.some(row => row.restoChAr != null) ? data.reduce((sum, row) => sum + (row.restoChAr || 0), 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—'}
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
            <td className="border p-1" />
          </tr>

      </tbody></table></div>
    <div className="flex justify-end"><Button native type="button" disabled={busy || !hasChanges || !rates} onClick={saveAll} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 font-semibold text-primary-foreground"><Save size={16} />{busy ? 'Guardando…' : 'Guardar planilla'}</Button></div>
    {pairing && canLinkTrips && <PairDialog available={eligible} onSave={pair} onClose={() => setPairing(false)} />}
  </div>;
}
