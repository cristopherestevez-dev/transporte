"use client";
import useFinancialRevision from "@/hooks/useFinancialRevision";
import RowActionsMenu from "@/app/components/ui/RowActionsMenu";
import CopyableTableCell from "@/app/components/ui/CopyableTableCell";
import { idViaje } from "@/lib/idViaje";
import { invoiceTypeLabel as getTipoLabel } from "@/lib/invoice-types.mjs";
import Title from "@/app/components/ui/Title/Title";
import Button from "@/app/components/ui/Button/button";
import { ArrowLeft, Eye, Pencil, Plus, ReceiptText, Search, Trash2, X } from "lucide-react";


import { useState, useEffect, useMemo } from "react";
import Link from "next/link";


import api from "@/services/api";
import { AppDialog, DialogHeader, DialogBody, DialogFooter } from "@/app/components/ui/ModalWrapper/AppDialog";
import TripDocuments from "@/app/components/TripDocuments";
import TripCarrierPayment from "@/app/components/TripCarrierPayment";
import TripGroupPayment from "@/app/components/TripGroupPayment";
import TripEditDialog from "@/app/components/TripEditDialog";
import InvoiceRegistration from "@/app/components/InvoiceRegistration";
import SelectSearch from "../components/ui/SelectSearch/Select";
import Pagination, { PageSizeSelect } from '../components/ui/Pagination/Pagination';
import { companyActivity, tripPerformer } from "@/lib/company-activity.mjs";
import { paymentKey, paymentScope, pendingPayment, canGroupPayment, groupedPayment } from '@/lib/company-payment-group.mjs';
import { amounts, summarize, balanceRows } from '@/lib/balance.mjs';
import FacturaAdjunto from '@/app/components/ui/FacturaAdjunto/FacturaAdjunto';
import ComprobanteOperacion from '@/app/components/ui/ComprobanteOperacion/ComprobanteOperacion';

import { useAuth } from "../contexts/AuthContext";

const PLAZO_OPTIONS = [15, 30, 45, 60, 90];

function getVencimientoBadge(fecha, plazo) {
  if (!fecha) return { label: "-", color: "bg-default-100 text-default-500" };

  const fechaEmision = new Date(fecha + "T00:00:00");
  const vencimiento = new Date(fechaEmision);
  vencimiento.setDate(fechaEmision.getDate() + (plazo || 30));

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const timeDiff = vencimiento - today;
  const daysDiff = Math.ceil(timeDiff / (1000 * 3600 * 24));

  const fechaStr = vencimiento.toLocaleDateString("es-AR");

  if (daysDiff < 0) {
    return {
      label: fechaStr,
      color: "bg-red-500/15 text-red-500 border border-red-500/30",
      tooltip: "Vencida",
    };
  } else if (daysDiff <= 15) {
    return {
      label: fechaStr,
      color: "bg-yellow-500/15 text-yellow-500 border border-yellow-500/30",
      tooltip: `${daysDiff} días restantes`,
    };
  } else if (daysDiff <= 30) {
    return {
      label: fechaStr,
      color: "bg-blue-500/15 text-blue-500 border border-blue-500/30",
      tooltip: `${daysDiff} días restantes`,
    };
  } else {
    return {
      label: fechaStr,
      color: "bg-green-500/15 text-green-500 border border-green-500/30",
      tooltip: `${daysDiff} días restantes`,
    };
  }
}

export default function EmpresaDetail({ id, tipo = 'proveedor' }) {
  const { tienePermiso } = useAuth();
  const canViewBilling = tienePermiso("facturacion");
  const [empresa, setEmpresa] = useState(null);
  const [addingInvoice, setAddingInvoice] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState(null);
  const [editingTrip, setEditingTrip] = useState(null);
  const [deletingInvoice, setDeletingInvoice] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  async function deleteInvoice() {
    if (!deletingInvoice || deleteBusy) return;
    setDeleteBusy(true); setDeleteError('');
    try {
      const item = deletingInvoice;
      const version = item.updatedAt ? `?version=${encodeURIComponent(item.updatedAt)}` : '';
      await api.delete(`/facturacion/${item.endpoint}/${item._id || item.id}${version}`);
      setFacturas(previous => previous.filter(row => !(row.endpoint === item.endpoint && (row._id || row.id) === (item._id || item.id))));
      setDeletingInvoice(null);
    } catch (err) { setDeleteError(err.message); }
    finally { setDeleteBusy(false); }
  }
  const [facturas, setFacturas] = useState([]);
  const [viajes, setViajes] = useState([]);
  const financialRevision = useFinancialRevision();
  useEffect(() => {
    if (!financialRevision) return;
    let active = true;
    api.get(`/${tipo === 'fletero' ? 'fleteros' : 'proveedores'}/${id}/viajes`)
      .then(trips => { if (active) setViajes(trips); })
      .catch(error => { if (active) setTripError('No se pudieron actualizar los viajes: ' + error.message); });
    return () => { active = false; };
  }, [financialRevision, id, tipo]);
  const [selectedPayments, setSelectedPayments] = useState([]);
  const canGroup = tipo === 'fletero' && canViewBilling;
  const paymentGroup = [...new Map(companyActivity(facturas, viajes, tipo)
    .filter(row => selectedPayments.includes(paymentKey(row)) && canGroupPayment(row))
    .map(row => [paymentKey(row), row])).values()];
  const groupItem = paymentGroup.some(row => row.isTrip) ? null : groupedPayment(paymentGroup);
  useEffect(() => { setSelectedPayments([]); }, [id, tipo]);
  const paymentCheckbox = item => {
    const key = paymentKey(item), checked = selectedPayments.includes(key);
    return <td className="w-12 px-4 py-3 text-center align-middle"><input type="checkbox" className="size-4 align-middle accent-primary" aria-label={`Seleccionar pago ${item.numero_comprobante || item.codigoViaje || ''}`} checked={checked} disabled={!checked && !canGroupPayment(item, paymentGroup)} onChange={() => setSelectedPayments(previous => checked ? previous.filter(value => value !== key) : [...previous, key])} /></td>;
  };
  const [pendingCarrierPayment, setPendingCarrierPayment] = useState(null);
  const [tripError, setTripError] = useState('');
  const canViewTrips = tienePermiso("viajes") || tienePermiso("cotizador");
  function saveTripAttachment(trip, archivoPago) {
    setViajes(previous => previous.map(row => row.scope === trip.scope && String(row._id || row.id) === String(trip._id || trip.id) ? { ...row, archivoPago } : row));
  }
  const editTripButton = trip => <Button native type="button" key={`${trip.scope}/${trip._id || trip.id}`} disabled={!canViewTrips} title={canViewTrips ? `Editar viaje ${trip.codigoViaje || trip.numeroOperativo || ''}` : 'Necesitás permiso de Viajes para editar'} onClick={() => setEditingTrip(trip)} className="flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-sm text-primary hover:bg-primary/10 disabled:opacity-40"><Pencil size={18} />Editar viaje {trip.codigoViaje || trip.numeroOperativo || ""}</Button>;
  const tripAttachment = trip => <FacturaAdjunto key={`${trip.scope}/${trip._id || trip.id}`} menuItem tipo="comprobante" item={trip} endpointOverride={`/facturacion/viajes/${trip.scope}/${trip._id || trip.id}/comprobante`} onChange={archivoPago => saveTripAttachment(trip, archivoPago)} />;
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);

  useEffect(() => {
    let active = true;
    async function fetchData() {
      try {
        setLoading(true); setError(''); setTripError(''); setViajes([]); setFacturas([]);

        // Fetch proveedor data
        const found = await api.get(`/${tipo === 'fletero' ? 'fleteros' : 'proveedores'}/${id}`);
        if (!active) return;
        setEmpresa(found);
        if (found) {
          try { const trips = await api.get(`/${tipo === 'fletero' ? 'fleteros' : 'proveedores'}/${id}/viajes`); if (active) setViajes(trips); }
          catch (err) { if (active) setTripError('No se pudieron cargar los viajes: ' + err.message); }
          if (!active) return;
        }

        if (found && canViewBilling) {
          // Fetch all facturacion data and filter by this empresa's razon_social/cuit
          const [cobranzasNac, cobranzasInt, pagosNac, pagosInt] =
            await Promise.all([
              api.getCobranzasNacionales(),
              api.getCobranzasInternacionales(),
              api.getPagosNacionales(),
              api.getPagosInternacionales(),
            ]);

          const allFacturas = [
            ...(cobranzasNac || []).map((f) => ({
              ...f,
              origen: "Cobranza Nacional",
              endpoint: "cobranzas/nacionales",
            })),
            ...(cobranzasInt || []).map((f) => ({
              ...f,
              origen: "Cobranza Internacional",
              endpoint: "cobranzas/internacionales",
            })),
            ...(pagosNac || []).map((f) => ({ ...f, origen: "Pago Nacional", endpoint: "pagos/nacionales" })),
            ...(pagosInt || []).map((f) => ({
              ...f,
              origen: "Pago Internacional",
              endpoint: "pagos/internacionales",
            })),
          ];

          // Filter by matching cuit OR razon_social
          const empresaCuit = (found.cuil_cuit || "").trim().toLowerCase();
          const empresaNombre = (found.nombre || "").trim().toLowerCase();

          const filtered = allFacturas.filter((f) => {
            const fCuit = (f.cuit || "").trim().toLowerCase();
            const fRazon = (f.razon_social || "").trim().toLowerCase();
            const normalizedCuit = value => value.replace(/\D/g, '');
            return empresaCuit && fCuit
              ? normalizedCuit(fCuit) === normalizedCuit(empresaCuit)
              : Boolean(empresaNombre && fRazon === empresaNombre);
          });

          if (active) setFacturas(filtered);
        }
      } catch (err) {
        if (active) setError(err.message);
        console.error("Error loading empresa detail:", err);
      } finally {
        if (active) setLoading(false);
      }
    }
    fetchData();
    return () => { active = false; };
  }, [id, tipo, canViewBilling]);

  useEffect(() => { setAddingInvoice(false); }, [id, tipo]);

  // Handle plazo change locally
  const handlePlazoChange = async (facturaId, newPlazo) => {
    const item = facturas.find(f => (f._id || f.id) === facturaId);
    try {
      const saved = await api.patch(`/facturacion/${item.endpoint}/${facturaId}`, { plazo: Number(newPlazo) });
      setFacturas(prev => prev.map(f => (f._id || f.id) === facturaId ? { ...f, ...saved } : f));
    } catch (error) { alert("No se pudo guardar el plazo: " + error.message); }
  };

  // View factura PDF
  const viewFactura = (item) => {
    if (item.orden_pago_url) {
      window.open(item.orden_pago_url, "_blank");
    } else {
      alert("No hay PDF disponible para esta factura.");
    }
  };

  const activity = useMemo(() => companyActivity(facturas, viajes, tipo), [facturas, viajes, tipo]);
  const tripLinks = trips => trips?.length ? <div className="flex flex-col gap-1">{trips.map(trip => {
    const key = `${trip.scope}/${trip._id || trip.id}`;
    const label = idViaje(trip.numeroOperativo, trip.scope === "internacionales" ? "internacional" : "nacional", trip.codigoViaje);
    return canViewTrips ? <Link key={key} href={`/viajes/${trip.scope === 'internacionales' ? 'internacional' : 'nacional'}/${trip._id || trip.id}?desde=viajes`} className="text-primary hover:text-secondary hover:underline">{label}</Link> : <span key={key}>{label}</span>;
  })}</div> : '—';

  // Search filter
  const filteredFacturas = useMemo(() => {
    if (!searchTerm.trim()) return activity;
    const term = searchTerm.toLowerCase();
    return activity.filter(
      (f) =>
        (f.numero_comprobante || "").toLowerCase().includes(term) ||
        (f.detalle || '').toLowerCase().includes(term) ||
        (f.fecha || "").includes(term) ||
        (f.tipo_comprobante || "").toLowerCase().includes(term) ||
        (f.transportista || "").toLowerCase().includes(term) ||
        f.trips.some(trip => `${idViaje(trip.numeroOperativo, trip.scope === "internacionales" ? "internacional" : "nacional", trip.codigoViaje)} ${tripPerformer(trip)}`.toLowerCase().includes(term)) ||
        (f.origen || "").toLowerCase().includes(term),
    );
  }, [activity, searchTerm]);

  const balances = useMemo(() => {
    const groups = {};
    for (const row of facturas) {
      if (!balanceRows([row]).length) continue;
      const moneda = row.moneda || 'Sin definir';
      (groups[moneda] ||= []).push({ ...row, direction: row.endpoint.startsWith('cobranzas') ? 'emitida' : 'recibida' });
    }
    return Object.entries(groups).map(([moneda, rows]) => ({ moneda, ...summarize(rows) }));
  }, [facturas]);
  const shownFacturas = filteredFacturas.slice((page - 1) * pageSize, page * pageSize);
  const pageControls = { page, pageSize, total: filteredFacturas.length, totalPages: Math.ceil(filteredFacturas.length / pageSize), onPageChange: setPage, onPageSizeChange: value => { setPageSize(value); setPage(1); } };
  const money = (cents, moneda) => ['ARS', 'USD', 'CLP'].includes(moneda) ? new Intl.NumberFormat('es-AR', { style: 'currency', currency: moneda }).format(cents / 100) : new Intl.NumberFormat('es-AR', { minimumFractionDigits: 2 }).format(cents / 100) + ' (moneda sin definir)';
  useEffect(() => { setPage(1); }, [searchTerm, id, tipo]);
  useEffect(() => { setPage(current => Math.min(current, Math.max(1, Math.ceil(filteredFacturas.length / pageSize)))); }, [filteredFacturas.length, pageSize]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (error) return <div className="p-6"><p role="alert" className="text-danger">{error}</p><Link href="/empresas" className="text-primary">Volver a Empresas</Link></div>;
  if (!empresa) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-background">
        <p className="text-lg text-foreground/60">Empresa no encontrada</p>
        <Link href="/empresas" className="text-primary hover:underline">
          Volver a Empresas
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground pb-20">
      {/* Header */}
      <div className="sticky top-0 z-30 bg-background/80 backdrop-blur-lg border-b border-divider">
        <div className="w-full min-w-0 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Title content="Volver"><Link
              href="/empresas"
              className="p-2 -ml-2 rounded-full hover:bg-content2 transition-colors"
            >
              <ArrowLeft className="text-foreground/70" />
            </Link></Title>
            <div>
              <h1 className="text-xl font-bold flex items-center gap-2">
                {empresa.nombre}
                <span className="px-2 py-0.5 rounded text-xs font-mono bg-content2 border border-divider">
                  {empresa.cuil_cuit}
                </span>
              </h1>
              <p className="text-xs text-foreground/50">
                {tipo === 'fletero' ? 'Fletero · Viajes, facturas y balance' : 'Proveedor · Viajes, facturas y balance'}
              </p>
            </div>
          </div>

          {canViewBilling && <Button native type="button" onClick={() => setAddingInvoice(true)} className="flex items-center gap-2 rounded-lg bg-primary text-primary-foreground px-4 py-2"><Plus size={18} />Agregar factura</Button>}
        </div>
      </div>

      {editingTrip && <TripEditDialog key={`${editingTrip.scope}/${editingTrip._id}`} trip={editingTrip} onClose={() => setEditingTrip(null)} onSaved={saved => {
        setViajes(previous => previous.map(row => row.scope === saved.scope && String(row._id || row.id) === String(saved._id || saved.id) ? { ...row, ...saved } : row));
        setEditingTrip(null);
        api.get(`/${tipo === 'fletero' ? 'fleteros' : 'proveedores'}/${id}/viajes`).then(setViajes).catch(err => setTripError(err.message));
      }} />}
      <AppDialog isOpen={!!editingInvoice} onClose={() => setEditingInvoice(null)} size="5xl">
        <DialogHeader>Editar factura</DialogHeader>
        <DialogBody>{editingInvoice && <InvoiceRegistration key={editingInvoice.endpoint + editingInvoice._id} initialEntity={empresa} entityType={tipo} initialInvoice={editingInvoice}
          onCancel={() => setEditingInvoice(null)} onSaved={(saved, endpoint) => {
            setFacturas(previous => previous.map(row => row.endpoint === endpoint && (row._id || row.id) === (saved._id || saved.id) ? { ...row, ...saved } : row));
            setEditingInvoice(null);
          }} />}</DialogBody>
      </AppDialog>
      <AppDialog isOpen={!!deletingInvoice} onClose={() => { if (!deleteBusy) setDeletingInvoice(null); }} isDismissable={!deleteBusy} isKeyboardDismissDisabled={deleteBusy}>
        <DialogHeader>Eliminar factura</DialogHeader>
        <DialogBody><p>¿Eliminar el comprobante {deletingInvoice?.numero_comprobante}? También se quitará del Balance.</p>{deleteError && <p role="alert" className="text-danger mt-3">{deleteError}</p>}</DialogBody>
        <DialogFooter><Button disabled={deleteBusy} variant="bordered" onPress={() => setDeletingInvoice(null)}>Cancelar</Button><Button color="danger" isLoading={deleteBusy} onPress={deleteInvoice}>Eliminar</Button></DialogFooter>
      </AppDialog>

      {/* Content */}
      <div className="w-full min-w-0 py-8">
        {canViewBilling && addingInvoice && <InvoiceRegistration key={id + tipo} initialEntity={empresa} entityType={tipo}
          onCancel={() => setAddingInvoice(false)} onSaved={(saved, endpoint) => {
            setFacturas(previous => [{ ...saved, endpoint, origen: `${endpoint.startsWith('cobranzas') ? 'Cobranza' : 'Pago'} ${endpoint.endsWith('internacionales') ? 'Internacional' : 'Nacional'}` }, ...previous]);
            setAddingInvoice(false); setPage(1);
            api.get(`/${tipo === 'fletero' ? 'fleteros' : 'proveedores'}/${id}/viajes`).then(setViajes).catch(err => setTripError('La factura se guardó, pero no se pudieron actualizar los viajes: ' + err.message));
          }} />}
        {!canViewBilling && <p className="text-default-500">Tu perfil no tiene permiso para consultar facturación.</p>}
        {canViewBilling && balances.map(balance => <section key={balance.moneda} className="mb-6 p-4 rounded-xl border border-divider bg-content1"><h2 className="font-semibold mb-3">Balance · {balance.moneda}</h2><dl className="grid grid-cols-2 md:grid-cols-4 gap-4">{[['emitted', 'Facturado emitido'], ['received', 'Facturado recibido'], ['collected', 'Cobrado'], ['paid', 'Pagado'], ['receivable', 'Pendiente de cobrar'], ['payable', 'Pendiente de pagar'], ['balance', 'Balance de facturación'], ['pending', 'Saldo pendiente neto']].map(([key, label]) => <div key={key}><dt className="text-xs text-default-500">{label}</dt><dd className={`font-semibold mt-1 ${balance[key] < 0 ? 'text-danger' : 'text-foreground'}`}>{money(balance[key], balance.moneda)}</dd></div>)}</dl></section>)}
        {tripError && <p role="alert" className="text-danger mb-4">{tripError}</p>}
        {/* Search bar */}
        <div className="mb-6 flex items-center gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-default-400"
              size={18}
            />
            <input
              type="text"
              placeholder="Buscar por número, fecha, detalle..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-divider rounded-lg bg-content1 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm"
            />
          </div>
          {searchTerm && (
            <Button native
              onClick={() => setSearchTerm("")}
              className="flex items-center gap-1 text-foreground/60 hover:text-danger text-sm"
            >
              <X size={16} /> Limpiar
            </Button>
          )}
          <span className="text-sm text-foreground/50 ml-auto">
            {filteredFacturas.length} registro(s)
          </span>
          <PageSizeSelect {...pageControls} />
        </div>

        {canGroup && <div className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-divider bg-content1 p-4 text-sm">
          <span>Seleccioná dos o más pagos del mismo ámbito y moneda para emitir una sola orden.</span>
          {paymentGroup.length > 0 && <><strong>{paymentGroup.length} {paymentGroup.some(row => row.isTrip) ? "viajes seleccionados" : `pagos seleccionados · ${paymentGroup.reduce((sum, row) => sum + Math.round(pendingPayment(row) * 100), 0) / 100} ${groupItem.moneda}`}</strong><Button native type="button" onClick={() => setSelectedPayments([])} className="inline-flex min-h-10 items-center justify-center rounded-lg px-4 py-2 font-medium text-primary hover:bg-primary/10">Limpiar selección</Button></>}
          {paymentGroup.length > 1 && paymentGroup.some(row => row.isTrip) && <TripGroupPayment key={paymentGroup.map(paymentKey).join('|')} trips={paymentGroup} carrier={empresa} onSaved={saved => { setFacturas(previous => { const endpoint = `pagos/${paymentScope(paymentGroup[0])}`; const updates = new Map(saved.map(row => [paymentKey({ ...row, endpoint }), { ...row, endpoint }])); return [...previous.filter(row => !updates.has(paymentKey(row))), ...updates.values()]; }); setSelectedPayments([]); }} />}
          {paymentGroup.length > 1 && !paymentGroup.some(row => row.isTrip) && <ComprobanteOperacion key={paymentGroup.map(paymentKey).join('|')} item={groupItem} invoices={paymentGroup.map(row => ({ ...row, importeOrden: pendingPayment(row) }))} onChange={saved => {
            const updates = new Map(saved.map(row => [paymentKey({ ...row, endpoint: groupItem.endpoint }), row]));
            setFacturas(previous => previous.map(row => updates.has(paymentKey(row)) ? { ...row, ...updates.get(paymentKey(row)) } : row));
            setSelectedPayments([]);
          }} />}
        </div>}
        {/* Table */}
        <div className="min-w-0 bg-content1 rounded-xl">
          <div className="table-frame">
            <table className="w-full border-collapse">
              <thead className="bg-brand-navy">
                <tr>
                  {canGroup && <th className="w-12 px-4 py-3 text-center text-xs text-white">Seleccionar</th>}
                  <th className="px-4 py-3 text-left text-xs font-semibold text-white uppercase tracking-wider">
                    Fecha
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-white uppercase tracking-wider">
                    ID Viaje
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-white uppercase tracking-wider">
                    Nº Factura
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-white uppercase tracking-wider">
                    Tipo de comprobante
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-white uppercase tracking-wider">
                    Detalle
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-white uppercase tracking-wider">
                    Realizado por
                  </th>
                  <th className="px-4 py-3 text-center text-xs font-semibold text-white uppercase tracking-wider">
                    Días Venc.
                  </th>
                  <th className="px-4 py-3 text-center text-xs font-semibold text-white uppercase tracking-wider">
                    Fecha Venc.
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-semibold text-white uppercase tracking-wider">
                    Monto
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-semibold text-white uppercase">Pagado / Cobrado</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold text-white uppercase">Saldo pendiente</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-white uppercase">Estado</th>
                  <th className="company-actions-cell bg-brand-navy px-4 py-3 text-center text-xs font-semibold text-white uppercase">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredFacturas.length === 0 ? (
                  <tr>
                    <CopyableTableCell
                      colSpan={canGroup ? 14 : 13}
                      className="px-4 py-12 text-center text-foreground/50"
                    >
                      No se encontraron viajes ni facturas para esta empresa.
                    </CopyableTableCell>
                  </tr>
                ) : (
                  shownFacturas.map((item) => {
                    if (item.isTrip) return <tr key={`${item.endpoint}/${item._id || item.id}`} className="bg-content1 hover:bg-content2 transition-colors border-b border-divider">
                      {canGroup && paymentCheckbox(item)}
                      <CopyableTableCell className="px-4 py-3 text-sm">{item.fecha || '—'}</CopyableTableCell>
                      <CopyableTableCell className="px-4 py-3 text-sm font-mono">{tripLinks(item.trips)}</CopyableTableCell>
                      <CopyableTableCell className="px-4 py-3 text-sm font-mono">{item.numero_comprobante?.trim() || 'Sin facturar'}</CopyableTableCell>
                      <CopyableTableCell className="px-4 py-3 text-sm whitespace-nowrap">{item.tipo_comprobante ? getTipoLabel(item.tipo_comprobante) : 'Sin facturar'}</CopyableTableCell>
                      <CopyableTableCell className="px-4 py-3 text-sm"><span className="whitespace-pre-wrap break-words">{item.detalle}</span><span className="block text-[10px] text-foreground/40">{item.origen}</span></CopyableTableCell>
                      <CopyableTableCell className="px-4 py-3 text-sm">{tripPerformer(item)}</CopyableTableCell>
                      <CopyableTableCell className="px-4 py-3 text-center">—</CopyableTableCell>
                      <CopyableTableCell className="px-4 py-3 text-center">—</CopyableTableCell>
                      <CopyableTableCell className="px-4 py-3 text-right whitespace-nowrap">{[['ARS', item.tarifaTotalAr], ['USD', item.tarifaTotalUsd]].filter(([, value]) => value !== null && value !== undefined && value !== '').map(([currency, value]) => <span key={currency} className="block">{money(Math.round(Number(value) * 100), currency)}</span>)}{item.tarifaTotalAr == null && item.tarifaTotalUsd == null ? '—' : null}</CopyableTableCell>
                      <CopyableTableCell className="px-4 py-3 text-right">—</CopyableTableCell>
                      <CopyableTableCell className="px-4 py-3 text-right">—</CopyableTableCell>
                      <CopyableTableCell className="px-4 py-3 text-sm">{tipo === 'fletero' && canViewBilling ? <TripCarrierPayment trip={item} onRegistered={saved => { setPendingCarrierPayment(String(saved._id || saved.id)); setFacturas(previous => [...previous.filter(row => !(row.endpoint === saved.endpoint && String(row._id || row.id) === String(saved._id || saved.id))), saved]); }} /> : ({ pendiente: 'Pendiente', en_transito: 'En tránsito', finalizado: 'Finalizado', cancelado: 'Cancelado' })[item.estado] || '—'}</CopyableTableCell>
                      <CopyableTableCell className="company-actions-cell bg-content1 px-3 py-3 text-center"><RowActionsMenu label={`Acciones del viaje ${item.codigoViaje || item.numeroOperativo || ''}`}>{editTripButton(item)}<TripDocuments trip={item} menuItem /><div className="border-t border-divider pt-1">{tripAttachment(item)}</div></RowActionsMenu></CopyableTableCell>
                    </tr>;
                    const plazo = item.plazo ?? 30;
                    const badge = getVencimientoBadge(item.fecha, plazo);

                    return (
                      <tr
                        key={`${item.endpoint}/${item._id || item.id}/${item.trips[0]?.scope || ''}/${item.trips[0]?._id || item.trips[0]?.id || ''}`}
                        className="bg-content1 hover:bg-content2 transition-colors border-b border-divider"
                      >
                        {/* Fecha */}
                        {canGroup && paymentCheckbox(item)}
                        <CopyableTableCell className="px-4 py-3 text-sm text-foreground">
                          {item.fecha || "-"}
                        </CopyableTableCell>

                        <CopyableTableCell className="px-4 py-3 text-sm font-mono">{tripLinks(item.trips)}</CopyableTableCell>
                        {/* Número de factura */}
                        <CopyableTableCell className="px-4 py-3 text-sm text-foreground font-mono">
                          {item.numero_comprobante?.trim() || 'Sin facturar'}
                        </CopyableTableCell>

                        {/* Detalle */}
                        <CopyableTableCell className="px-4 py-3 text-sm text-foreground whitespace-nowrap">{getTipoLabel(item.tipo_comprobante)}</CopyableTableCell>
                        <CopyableTableCell className="px-4 py-3 text-sm text-foreground">
                          <div className="flex flex-col">
                            <span className="text-sm whitespace-pre-wrap break-words">{item.detalle || '—'}</span>
                            {tipo === 'fletero' && item.trips.map(trip => <span key={`detalle/${trip.scope}/${trip._id || trip.id}`} className="text-sm whitespace-pre-wrap break-words">{trip.origen} → {trip.destino}{trip.detalle ? ` · ${trip.detalle}` : ''}</span>)}
                            <span className="text-[10px] text-foreground/40">
                              {item.origen}
                            </span>
                          </div>
                        </CopyableTableCell>

                        {/* Realizó el viaje */}
                        <CopyableTableCell className="px-4 py-3 text-sm text-foreground">
                          {item.trips.length ? <div className="flex flex-col gap-1">{item.trips.map(trip => <span key={`${trip.scope}/${trip._id || trip.id}`}>{tripPerformer(trip)}</span>)}</div> : item.transportista || '—'}
                        </CopyableTableCell>

                        {/* Días de vencimiento (select) */}
                        <CopyableTableCell className="px-4 py-3 text-center flex justify-center">
                          {(() => {
                            const options = PLAZO_OPTIONS.map((d) => ({
                              label: `${d} días`,
                              value: d,
                            }));
                            const selectedOption = options.find((opt) => opt.value === plazo);
                            return (
                              <SelectSearch
                                options={options}
                                selectedOption={selectedOption}
                                onOptionChange={(opt) =>
                                  handlePlazoChange(item._id || item.id, opt.value)
                                }
                                className="h-8 border-divider"
                                width="110px"
                              />
                            );
                          })()}
                        </CopyableTableCell>

                        {/* Fecha de vencimiento (pastilla color) */}
                        <CopyableTableCell className="px-4 py-3 text-center">
                          <Title content={badge.tooltip}><span
                            className={`inline-block px-3 py-1 rounded-full text-xs font-bold ${badge.color}`}

                          >
                            {badge.label}
                          </span></Title>
                        </CopyableTableCell>

                        {/* Monto */}
                        <CopyableTableCell className="px-4 py-3 text-sm text-foreground text-right font-mono font-medium">
                          {money(amounts(item).total, item.moneda || 'Sin definir')}
                          {tipo === 'fletero' && item.trips.flatMap(trip => [['ARS', trip.tarifaTotalAr], ['USD', trip.tarifaTotalUsd]].filter(([, value]) => value !== null && value !== undefined && value !== '').map(([currency, value]) => <span key={`${trip.scope}/${trip._id || trip.id}/${currency}`} className="block text-xs font-normal text-default-500">Viaje: {money(Math.round(Number(value) * 100), currency)}</span>))}
                        </CopyableTableCell>

                        <CopyableTableCell className="px-4 py-3 text-sm text-right whitespace-nowrap">{money(amounts(item).paid, item.moneda || 'Sin definir')}</CopyableTableCell>
                        <CopyableTableCell className="px-4 py-3 text-sm text-right whitespace-nowrap">{money(amounts(item).pending, item.moneda || 'Sin definir')}</CopyableTableCell>
                        <CopyableTableCell className="px-4 py-3 text-sm whitespace-nowrap"><ComprobanteOperacion item={item} initialAction={pendingCarrierPayment === String(item._id || item.id) ? "pagado" : undefined} onInitialActionConsumed={() => setPendingCarrierPayment(null)} onChange={saved => setFacturas(previous => previous.map(row => row.endpoint === item.endpoint && String(row._id || row.id) === String(item._id || item.id) ? { ...row, ...saved } : row))} /></CopyableTableCell>
                        <CopyableTableCell className="company-actions-cell bg-content1 px-3 py-3 text-center"><RowActionsMenu label="Acciones del viaje y la factura">
                          {item.trips.map(editTripButton)}
                          <TripDocuments invoice={item} menuItem />
                          {item.trips.map(trip => <TripDocuments key={`docs/${trip.scope}/${trip._id || trip.id}`} trip={trip} menuItem />)}
                          <Button native type="button" title="Editar factura" aria-label="Editar factura" onClick={() => setEditingInvoice(item)} className="flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-sm text-primary hover:bg-primary/10"><ReceiptText size={18} />Editar factura</Button>
                          <Button native type="button" title="Eliminar factura" onClick={() => { setDeletingInvoice(item); setDeleteError(''); }} className="flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-sm text-danger hover:bg-danger/10"><Trash2 size={18} />Eliminar factura</Button>
                          <FacturaAdjunto menuItem item={item} onChange={archivoFactura => setFacturas(previous => previous.map(row => row._id === item._id && row.endpoint === item.endpoint ? { ...row, archivoFactura } : row))} />
                          {item.orden_pago_url && <Button native
                            onClick={() => viewFactura(item)}
                            className="flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-sm text-primary hover:bg-primary/10"
                            title="Ver factura"
                          >
                            <Eye size={16} />Ver orden de pago
                          </Button>}
                          <div className="border-t border-divider pt-1">{item.trips.filter(trip => trip.archivoPago?.nombre).map(tripAttachment)}<FacturaAdjunto menuItem tipo="comprobante" item={item} onChange={archivoPago => setFacturas(previous => previous.map(row => row._id === item._id && row.endpoint === item.endpoint ? { ...row, archivoPago } : row))} /></div>
                        </RowActionsMenu></CopyableTableCell>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="px-4"><Pagination {...pageControls} /></div>
        </div>
      </div>
    </div>
  );
}
