"use client";
import { useState } from 'react';
import { formatTableAmount } from '@/lib/table-amounts.mjs';
import { advanceRows } from '@/lib/driver-advances.mjs';
import Button from '../Button/button';

const amount = value => formatTableAmount(value, 'ARS');
const input = 'min-h-9 w-full bg-transparent px-2 py-1 text-foreground outline-none focus:ring-2 focus:ring-focus';
export default function DriverAdvancesTable({ rows, busy, onChange, onAdd, onRemove, readOnly = false }) {
  const [selected, setSelected] = useState(null);
  const entries = advanceRows(rows);
  const selectedRow = entries.find(row => row.advanceKey === selected);
  const title = event => {
    const cell = event.target.closest('td, th');
    if (cell && event.currentTarget.contains(cell)) cell.title = cell.innerText || cell.querySelector('input, textarea, select')?.value || '';
  };
  return <section className="min-w-0 space-y-2">
    <h3 className="text-sm font-semibold">Adelantos del mes</h3>
    <div className="table-frame"><table onMouseOver={title} onFocus={title} className="w-full border-collapse text-xs [&_th]:border-divider [&_td]:border-divider">
      <thead className="bg-purple-600 text-white"><tr>{['Fecha', 'Importe / moneda', 'Detalle', 'Medio de pago', 'Total ARS'].map(label => <th key={label} className="border px-2 py-2 text-left whitespace-nowrap" title={label}>{label}</th>)}</tr></thead>
      <tbody>{entries.map(row => {
        const key = row.advanceKey, disabled = busy || readOnly || row.soloLectura;
        const change = field => event => onChange(key, field, event.target.value);
        return <tr key={key} onClick={() => setSelected(key)} onFocus={() => setSelected(key)} className={selected === key && !readOnly ? 'bg-primary/10 ring-1 ring-inset ring-primary/30' : 'hover:bg-content2/40'}>
          <td className="border p-0"><input type="date" aria-label="Fecha del adelanto" disabled={disabled} className={input} value={row.adelantoFecha || ''} onChange={change('adelantoFecha')} /></td>
          <td className="min-w-36 border p-0"><div className="flex"><input type="number" step="0.01" aria-label="Importe del adelanto" disabled={disabled} className={`${input} text-right`} value={row.adelantoMonto || ''} onChange={change('adelantoMonto')} /><select aria-label="Moneda del adelanto" disabled={disabled} className="border-l border-divider bg-content2 px-1" value={row.adelantoMoneda || 'ARS'} onChange={change('adelantoMoneda')}>{['ARS', 'USD', 'CLP'].map(currency => <option key={currency}>{currency}</option>)}</select></div></td>
          <td className="min-w-40 border p-0"><textarea aria-label="Detalle del adelanto" rows={2} maxLength={1000} disabled={disabled} className={`${input} resize-y`} value={row.adelantoDetalle || ''} onChange={change('adelantoDetalle')} /></td>
          <td className="border p-0"><select aria-label="Medio de pago del adelanto" disabled={disabled} className={input} value={row.adelantoMedioPago || ''} onChange={change('adelantoMedioPago')}><option value="">Seleccionar</option><option value="mercado_pago">Mercado Pago</option><option value="efectivo">Efectivo</option></select></td>
          <td className="border bg-purple-500/10 px-2 py-2 text-right tabular-nums whitespace-nowrap">{amount(row.adelantoAr)}</td>
        </tr>;
      })}</tbody>
      <tfoot><tr className="bg-purple-500/10 font-bold"><td colSpan={4} className="border px-2 py-2">TOTAL ADELANTOS</td><td className="border px-2 py-2 text-right whitespace-nowrap">{amount(rows.reduce((total, row) => total + (Number(row.adelantoAr) || 0), 0))}</td></tr></tfoot>
    </table></div>
    {!readOnly && (onAdd || onRemove) && <div className="flex flex-wrap items-center gap-4 pt-1">
      {onAdd && <Button native type="button" aria-label="Agregar renglón de adelanto" disabled={busy} onClick={onAdd} className="px-1 py-1 text-xs text-default-500 hover:text-primary disabled:opacity-40">+ Agregar renglón</Button>}
      {onRemove && <Button native type="button" disabled={busy || !selectedRow || selectedRow.soloLectura} title="Seleccioná una fila para eliminarla" onClick={() => { onRemove(selected); setSelected(null); }} className="px-1 py-1 text-xs text-default-500 hover:text-danger disabled:opacity-40">Eliminar renglón</Button>}
    </div>}

  </section>;
}
