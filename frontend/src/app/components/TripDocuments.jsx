"use client";
import Skeleton from "@/app/components/ui/Skeleton";
import { useEffect, useRef, useState } from 'react';
import { Files, FileText, Plus, Eye, Download } from 'lucide-react';
import api from '@/services/api';
import { idViaje } from '@/lib/idViaje';
import Button from './ui/Button/button';
import DocumentPreview from './ui/DocumentPreview';
import { AppDialog, DialogHeader, DialogBody } from './ui/ModalWrapper/AppDialog';

export default function TripDocuments({ trip, invoice, menuItem = false }) {
  const [open, setOpen] = useState(false), [docs, setDocs] = useState([]), [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [preview, setPreview] = useState(null);
  const picker = useRef(null), saving = useRef(false);
  const endpoint = invoice ? `/facturacion/${invoice.endpoint}/${invoice._id || invoice.id}/documentos` : `/facturacion/viajes/${trip.scope}/${trip._id || trip.id}/documentos`;
  const code = invoice ? `comprobante ${invoice.numero_comprobante || ''}` : `viaje ${idViaje(trip.numeroOperativo, trip.scope === 'internacionales' ? 'internacional' : 'nacional', trip.codigoViaje)}`;
  useEffect(() => {
    if (!open) return;
    let active = true; setLoading(true); setError('');
    api.get(endpoint).then(data => { if (active) setDocs(data || []); }).catch(err => { if (active) setError(err.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [open, endpoint]);
  useEffect(() => () => { if (preview?.url) URL.revokeObjectURL(preview.url); }, [preview]);
  async function upload(event) {
    const files = Array.from(event.target.files || []); event.target.value = '';
    if (!files.length || saving.current) return;
    if (files.some(file => !['application/pdf', 'image/jpeg'].includes(file.type) || file.size > 5 * 1024 * 1024)) { setError('Elegí PDF o JPG de hasta 5 MB por documento.'); return; }
    saving.current = true; setBusy(true); setError('');
    try {
      for (const file of files) {
        const contenido = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result.split(',')[1]); reader.onerror = () => reject(new Error('No se pudo leer el archivo.')); reader.readAsDataURL(file); });
        const saved = await api.post(endpoint, { nombre: file.name, tipo: file.type, contenido });
        setDocs(previous => [saved, ...previous]);
      }
    } catch (err) { setError(err.message); }
    finally { saving.current = false; setBusy(false); }
  }
  async function view(doc, download) {
    if (saving.current) return;
    saving.current = true; setBusy(true); setError('');
    try {
      const response = await fetch(`/api/backend${endpoint}/${doc._id}`, { cache: 'no-store' });
      if (!response.ok) { const data = await response.json(); throw new Error(data.message || 'No se pudo abrir el documento.'); }
      const url = !download && doc.tipo === 'application/pdf' ? `/api/backend${endpoint}/${doc._id}` : URL.createObjectURL(await response.blob());
      if (download) { const link = document.createElement('a'); link.href = url; link.download = doc.nombre; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
      else setPreview({ ...doc, url });
    } catch (err) { setError(err.message); }
    finally { saving.current = false; setBusy(false); }
  }
  return <>
    <Button native type="button" title={`Documentación del ${code}`} aria-label={`Documentación del ${code}`} onClick={() => setOpen(true)} className={menuItem ? 'flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-sm text-primary hover:bg-primary/10' : 'grid size-10 place-items-center rounded-lg text-primary hover:bg-primary/10'}><Files size={18} />{menuItem && `Documentación ${code}`}</Button>
    <AppDialog isOpen={open} size="7xl" onClose={() => { if (!busy) { setOpen(false); setPreview(null); } }} isDismissable={!busy} isKeyboardDismissDisabled={busy}>
      <DialogHeader>Documentación del {code}</DialogHeader>
      <DialogBody><div className="space-y-4">
        <input type="file" multiple accept="application/pdf,image/jpeg,.pdf,.jpg,.jpeg" ref={picker} onChange={upload} className="hidden" />
        <Button native type="button" disabled={busy || loading} onClick={() => picker.current?.click()} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50"><Plus size={18} />{busy ? 'Procesando…' : 'Agregar documentos'}</Button>
        <p className="text-xs text-default-500">PDF o JPG, hasta 5 MB por archivo. Podés agregar varios documentos.</p>
        {error && <p role="alert" className="text-danger">{error}</p>}
        {loading ? <Skeleton variant="list" header={false} rows={3} label="Cargando documentación…" /> : <ul className="space-y-2">{docs.map(doc => <li key={doc._id} className="flex items-center gap-3 rounded-lg border border-divider p-3"><FileText className="shrink-0 text-secondary" size={20} /><span className="min-w-0 flex-1 break-words text-sm">{doc.nombre}<span className="block text-xs text-default-500">{Math.ceil(doc.tamaño / 1024)} KB</span></span><Button native type="button" disabled={busy} title="Ver documento" aria-label={`Ver ${doc.nombre}`} onClick={() => view(doc, false)} className="rounded-lg p-2 text-primary hover:bg-primary/10"><Eye size={18} /></Button><Button native type="button" disabled={busy} title="Descargar documento" aria-label={`Descargar ${doc.nombre}`} onClick={() => view(doc, true)} className="rounded-lg p-2 text-primary hover:bg-primary/10"><Download size={18} /></Button></li>)}{!docs.length && <li className="text-sm text-default-500">Todavía no hay documentación cargada.</li>}</ul>}
        {preview && <DocumentPreview key={preview.url} file={preview} />}
      </div></DialogBody>
    </AppDialog>
  </>;
}
