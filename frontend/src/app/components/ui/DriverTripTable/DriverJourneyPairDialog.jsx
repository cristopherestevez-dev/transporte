"use client";
import { useRef, useState } from 'react';
import Button from '../Button/button';
import { AppDialog, DialogHeader, DialogBody, DialogFooter } from '../ModalWrapper/AppDialog';
import { sheetRowKey } from '@/lib/driver-sheet-state.mjs';
import { idViaje } from '@/lib/idViaje';
const inputClass = 'h-10 w-full min-w-0 rounded-lg border border-divider bg-content1 px-3 text-sm text-foreground';
const code = leg => idViaje(leg.numeroOperativo, leg.tipoViaje, leg.codigoViaje);

export default function DriverJourneyPairDialog({ available, onSave, onClose }) {
  const [ida, setIda] = useState(''), [vuelta, setVuelta] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const lock = useRef(false);
  async function save(event) {
    event.preventDefault();
    if (lock.current || !ida || !vuelta || ida === vuelta) return;
    lock.current = true; setBusy(true); setError('');
    try { await onSave([available.find(leg => sheetRowKey(leg) === ida), available.find(leg => sheetRowKey(leg) === vuelta)]); onClose(); }
    catch (failure) { setError(failure.message); }
    finally { lock.current = false; setBusy(false); }
  }
  return <AppDialog isOpen onClose={() => { if (!busy) onClose(); }} isDismissable={!busy} isKeyboardDismissDisabled={busy} size="2xl">
    <form onSubmit={save}><DialogHeader>Vincular ida y vuelta</DialogHeader><DialogBody>
      <p className="text-sm text-default-500">Elegí los dos viajes del mismo mes. Conservarán sus tarifas y se mostrarán juntos en un solo renglón. Los gastos existentes se suman.</p>
      {[['Viaje de ida', ida, setIda, vuelta], ['Viaje de vuelta', vuelta, setVuelta, ida]].map(([label, value, change, other]) => <label key={label} className="flex flex-col gap-1 text-sm">{label}<select required disabled={busy} className={inputClass} value={value} onChange={event => change(event.target.value)}><option value="">Seleccionar viaje…</option>{available.filter(leg => sheetRowKey(leg) !== other).map(leg => <option key={sheetRowKey(leg)} value={sheetRowKey(leg)}>{code(leg)} · {leg.fecha} · {leg.viaje}</option>)}</select></label>)}
      {error && <p role="alert" className="text-danger">{error}</p>}
    </DialogBody><DialogFooter><Button native type="button" disabled={busy} variant="bordered" onClick={onClose}>Cancelar</Button><Button native type="submit" disabled={busy || !ida || !vuelta || ida === vuelta} color="primary">{busy ? 'Vinculando…' : 'Vincular viajes'}</Button></DialogFooter></form>
  </AppDialog>;
}
