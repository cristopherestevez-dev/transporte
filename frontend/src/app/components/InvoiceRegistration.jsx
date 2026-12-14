"use client";
import { invoiceTypes as types } from "@/lib/invoice-types.mjs";
import { useEffect, useRef, useState } from 'react';
import Button from './ui/Button/button';
import api from '@/services/api';
import { invoiceRegistration } from '@/lib/invoice-registration.mjs';
import { FileUp } from 'lucide-react';
import { useToast } from './ui/Toast/Toast';


const input = 'w-full min-w-0 rounded-lg border border-divider bg-content1 text-foreground px-3 py-2 disabled:opacity-60';

export default function InvoiceRegistration({ initialEntity, entityType = 'proveedor', initialInvoice, onSaved, onCancel }) {
  const toast = useToast();
  const pdfInput = useRef(null);
  const readRequest = useRef(0);
  const pendingRecord = useRef(null);
  const [pdfFile, setPdfFile] = useState(null);
  const [readingPdf, setReadingPdf] = useState(false);
  const [pdfInfo, setPdfInfo] = useState(null);
  const [pdfReviewed, setPdfReviewed] = useState(false);
  const [attachmentPending, setAttachmentPending] = useState(false);
  const [form, setForm] = useState(() => ({ direction: initialInvoice ? (initialInvoice.endpoint.startsWith('pagos') ? 'recibida' : 'emitida') : entityType === 'fletero' ? 'recibida' : 'emitida', scope: initialInvoice?.endpoint.split('/')[1] || (initialEntity?.ambito === 'INTERNACIONAL' ? 'internacionales' : 'nacionales'), entityId: initialEntity?._id || initialEntity?.id || '', fecha: initialInvoice?.fecha || '', numero_comprobante: initialInvoice?.numero_comprobante || '', tipo_comprobante: initialInvoice?.tipo_comprobante || 'factura_a', moneda: initialInvoice?.moneda || 'ARS', monto: initialInvoice?.monto ?? '', plazo: initialInvoice?.plazo ?? 30, detalle: initialInvoice?.detalle || '' }));
  const [entities, setEntities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const hasMovements = !!initialInvoice && ((initialInvoice.monto_pagado || 0) > 0 || initialInvoice.historial_pagos?.length > 0 || ['pagado', 'cobrado', 'pago_parcial'].includes(initialInvoice.estado) || !!initialInvoice.orden_pago_url);
  const [revision, setRevision] = useState(0);
  const selected = entities.find(entity => String(entity._id || entity.id) === form.entityId);
  useEffect(() => () => { readRequest.current++; }, []);

  async function importPdf(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || savingRef.current || readingPdf) return;
    const request = ++readRequest.current;
    setReadingPdf(true); setError('');
    try {
      const { readInvoicePdf, invoiceEntityMatch, invoiceCounterpartyTaxIds, invoiceTaxIdCheck } = await import('@/lib/invoice-pdf.mjs');
      const result = await readInvoicePdf(file);
      if (request !== readRequest.current) return;
      const counterpartyTaxIds = invoiceCounterpartyTaxIds(result, form.direction);
      const entityId = initialEntity ? form.entityId : invoiceEntityMatch(counterpartyTaxIds, entities);
      const fields = result.fields;
      setForm(previous => ({ ...previous, entityId, fecha: fields.fecha || '', numero_comprobante: fields.numero_comprobante || '', tipo_comprobante: fields.tipo_comprobante || '', monto: fields.monto ?? '', moneda: fields.moneda || '', detalle: fields.detalle || '', plazo: fields.plazo ?? 30 }));
      setPdfFile(file); setPdfReviewed(false);
      const taxIdCheck = initialEntity ? invoiceTaxIdCheck(result, form.direction, initialEntity.cuil_cuit) : null;
      setPdfInfo({ name: file.name, count: Object.keys(fields).length, missingEntity: !entityId, taxIdCheck, issuerTaxId: result.issuerTaxId, customerTaxId: result.customerTaxId, taxIds: result.taxIds });
    } catch (err) { if (request === readRequest.current) setError(err.message || 'No se pudo leer el PDF.'); }
    finally { if (request === readRequest.current) setReadingPdf(false); }
  }

  useEffect(() => {
    let active = true;
    setLoading(true); setEntities([]); setError('');
    const request = form.direction === 'emitida' ? api.getProveedores() : api.getFleteros();
    request.then(data => { if (active) setEntities(data || []); })
      .catch(err => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [form.direction, revision]);

  async function save(event) {
    event.preventDefault();
    if (savingRef.current || readingPdf || (pdfFile && !pdfReviewed) || (!pendingRecord.current && (loading || !selected?.cuil_cuit))) return;
    savingRef.current = true;
    setSaving(true); setError('');
    try {
      const registration = pendingRecord.current || invoiceRegistration(form, entities);
      const { endpoint, payload } = registration;
      let saved;
      if (pendingRecord.current) saved = pendingRecord.current.saved;
      else if (initialInvoice) {
        const { razon_social, cuit, ...changes } = payload;
        const edits = hasMovements ? { detalle: changes.detalle, plazo: changes.plazo } : changes;
        saved = await api.patch(`/facturacion/${initialInvoice.endpoint}/${initialInvoice._id || initialInvoice.id}`, { ...edits, version: initialInvoice.updatedAt });
      } else saved = await api.post(`/facturacion/${endpoint}`, payload);
      if (pdfFile && !initialInvoice) {
        pendingRecord.current = { saved, endpoint };
        setAttachmentPending(true);
        const contenido = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result.split(',')[1]); reader.onerror = reject; reader.readAsDataURL(pdfFile); });
        const attachment = await api.post(`/facturacion/${endpoint}/${saved._id || saved.id}/archivo`, { nombre: pdfFile.name, tipo: 'application/pdf', contenido });
        saved = { ...saved, archivoFactura: attachment };
      }
      toast.success(initialInvoice ? 'Factura actualizada.' : 'Factura registrada en Facturación y Balance.');
      onSaved(saved, initialInvoice?.endpoint || endpoint);
    } catch (err) { setError(pendingRecord.current ? `La factura ya está guardada. No se pudo adjuntar el PDF: ${err.message}. Podés reintentar el adjunto sin volver a crearla.` : err.message); }
    finally { savingRef.current = false; setSaving(false); }
  }

  return <form onSubmit={save} className="bg-content1 border border-divider rounded-xl p-4 space-y-4 mb-6">
    <h2 className="font-semibold">{initialInvoice ? 'Editar factura o comprobante' : 'Registrar factura o comprobante'}</h2>
    {!initialInvoice && <div className="rounded-lg border border-divider bg-content2 p-3 space-y-2">
      <input ref={pdfInput} type="file" accept="application/pdf,.pdf" className="hidden" onChange={importPdf} />
      <Button native type="button" disabled={saving || loading || readingPdf || attachmentPending} onClick={() => pdfInput.current?.click()} className="inline-flex items-center gap-2 rounded-lg border border-divider bg-content1 px-4 py-2 disabled:opacity-50"><FileUp size={18} />{readingPdf ? 'Leyendo PDF…' : 'Cargar PDF de factura'}</Button>
      <p className="text-xs text-default-500">PDF con texto, hasta 5 MB y 20 páginas. Se lee en tu navegador; se adjunta al comprobante al guardar.</p>
      {pdfInfo && <div className="space-y-2 text-sm" role="status"><p>{pdfInfo.name} · {pdfInfo.count} campos detectados. Revisá y completá los datos antes de guardar.</p>
        {pdfInfo.missingEntity && <p className="text-warning">No se encontró una coincidencia única de CUIT. Seleccioná la empresa o fletero.</p>}
        <p className="text-xs text-default-500">CUIT emisor: {pdfInfo.issuerTaxId || 'Sin identificar'} · CUIT cliente: {pdfInfo.customerTaxId || 'Sin identificar'}{!pdfInfo.issuerTaxId && !pdfInfo.customerTaxId && pdfInfo.taxIds.length > 0 ? ` · CUIT encontrados: ${pdfInfo.taxIds.join(', ')}` : ''}</p>
        {pdfInfo.taxIdCheck?.status === 'mismatch' && <p className="text-warning">El CUIT {form.direction === 'recibida' ? 'del emisor' : 'del cliente'} del PDF ({pdfInfo.taxIdCheck.detectedTaxId}) es distinto al de esta empresa ({pdfInfo.taxIdCheck.expectedTaxId}). Verificá que corresponda a esta factura.</p>}
        {pdfInfo.taxIdCheck?.status === 'uncertain' && <p className="text-warning">No se pudo identificar con certeza el CUIT {form.direction === 'recibida' ? 'del emisor' : 'del cliente'}. CUIT de esta empresa: {pdfInfo.taxIdCheck.expectedTaxId}. Revisá el PDF antes de guardar.</p>}
        <label className="flex items-center gap-2"><input type="checkbox" required checked={pdfReviewed} disabled={saving || attachmentPending} onChange={event => setPdfReviewed(event.target.checked)} />Revisé los datos extraídos del PDF.</label>
      </div>}
    </div>}
    {hasMovements && <p className="text-sm text-default-500">Este comprobante tiene movimientos registrados. Podés actualizar el detalle y el plazo.</p>}
    {error && <p role="alert" className="text-danger">{error} <Button native type="button" disabled={saving || loading} onClick={() => setRevision(value => value + 1)} className="underline">Reintentar carga</Button></p>}
    <fieldset disabled={saving || readingPdf || attachmentPending} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <label className="grid gap-1">Dirección<select className={input} value={form.direction} disabled={!!initialEntity || !!initialInvoice} onChange={event => setForm({ ...form, direction: event.target.value, entityId: '' })}><option value="emitida">Emitida — facturamos</option><option value="recibida">Recibida — nos facturan</option></select></label>
      <label className="grid gap-1">Ámbito<select className={input} value={form.scope} disabled={!!initialInvoice} onChange={event => setForm({ ...form, scope: event.target.value })}><option value="nacionales">Nacional</option><option value="internacionales">Internacional</option></select></label>
      <label className="grid gap-1">Tipo<select required className={input} value={form.tipo_comprobante} disabled={hasMovements} onChange={event => setForm({ ...form, tipo_comprobante: event.target.value })}><option value="">Seleccionar tipo</option>{Object.entries(types).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label className="grid gap-1">Fecha<input required type="date" disabled={hasMovements} className={input} value={form.fecha} onChange={event => setForm({ ...form, fecha: event.target.value })} /></label>
      <label className="grid gap-1">{form.direction === 'emitida' ? 'Empresa / Proveedor' : 'Fletero'}<select required disabled={loading || !!initialEntity} className={input} value={form.entityId} onChange={event => setForm({ ...form, entityId: event.target.value })}>
        <option value="">{loading ? 'Cargando…' : 'Seleccionar…'}</option>
        {entities.map(entity => <option key={entity._id || entity.id} value={entity._id || entity.id}>{entity.nombre} · {entity.cuil_cuit || 'Sin CUIT'}</option>)}
      </select>{!loading && !error && !entities.length && <span className="text-xs text-default-500">No hay {form.direction === 'emitida' ? 'proveedores' : 'fleteros'} cargados.</span>}</label>
      <label className="grid gap-1">CUIT<input required readOnly className={input} value={selected?.cuil_cuit || ''} />{selected && !selected.cuil_cuit && <span className="text-xs text-danger">Completá el CUIT en la ficha antes de registrar el comprobante.</span>}</label>
      {[["Número", "numero_comprobante", "text"], ["Importe", "monto", "number"], ["Plazo de pago (días)", "plazo", "number"]].map(([label, key, type]) => <label key={key} className="grid gap-1">{label}<input required type={type} disabled={!!hasMovements && key !== 'plazo'} min={key === 'monto' ? '0.01' : key === 'plazo' ? '0' : undefined} step={key === 'monto' ? '0.01' : undefined} className={input} value={form[key]} onChange={event => setForm({ ...form, [key]: event.target.value })} /></label>)}
      <label className="grid gap-1">Moneda<select required className={input} value={form.moneda} disabled={hasMovements} onChange={event => setForm({ ...form, moneda: event.target.value })}><option value="">Seleccionar moneda</option>{['ARS', 'USD', 'CLP'].map(value => <option key={value}>{value}</option>)}</select></label>
      <label className="grid gap-1 sm:col-span-2 lg:col-span-3">Detalle de la factura<textarea maxLength={2000} rows={3} className={input} value={form.detalle} onChange={event => setForm({ ...form, detalle: event.target.value })} /></label>
    </fieldset>
    <div className="flex flex-wrap justify-end gap-3">
      <Button native type="button" disabled={saving || readingPdf} onClick={() => pendingRecord.current ? onSaved(pendingRecord.current.saved, pendingRecord.current.endpoint) : onCancel()} className="shrink-0 rounded-lg border border-divider bg-content1 text-foreground px-4 py-2 disabled:opacity-50">{attachmentPending ? 'Cerrar sin adjunto' : 'Cancelar'}</Button>
      <Button native type="submit" disabled={saving || loading || readingPdf || !selected?.cuil_cuit || (!!pdfFile && !pdfReviewed)} className="shrink-0 bg-primary text-primary-foreground rounded-lg px-4 py-2 disabled:opacity-50">{saving ? 'Guardando…' : attachmentPending ? 'Reintentar adjunto' : 'Guardar'}</Button>
    </div>
  </form>;
}
