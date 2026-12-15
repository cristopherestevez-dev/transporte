"use client";
import { forwardRef, useEffect, useRef, useState } from 'react';
import { ClipboardCopy, Check, CircleAlert } from 'lucide-react';
import Title from './Title/Title';
import { cellText, copyCellText } from '@/lib/cell-clipboard.mjs';

const CopyableTableCell = forwardRef(function CopyableTableCell({ children, className = '', ...props }, forwardedRef) {
  const cell = useRef(null), timer = useRef(null);
  const [available, setAvailable] = useState(false), [status, setStatus] = useState('');
  useEffect(() => {
    const node = cell.current;
    const update = () => {
      const value = node ? cellText(node) : '';
      setAvailable(!!value && !['—', '-'].includes(value) && !(props.colSpan > 1));
    };
    update();
    node?.addEventListener('input', update); node?.addEventListener('change', update);
    return () => { node?.removeEventListener('input', update); node?.removeEventListener('change', update); };
  }, [children, props.colSpan]);
  useEffect(() => () => clearTimeout(timer.current), []);
  async function copy(event) {
    event.stopPropagation();
    try { await copyCellText(cellText(cell.current), cell.current.ownerDocument); setStatus('copied'); }
    catch { setStatus('error'); }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setStatus(''), 1800);
  }
  const label = status === 'copied' ? 'Copiado' : status === 'error' ? 'No se pudo copiar. Reintentar' : 'Copiar dato';
  return <td {...props} className={`${className}${available ? ' app-copyable-cell' : ''}`} ref={node => {
    cell.current = node;
    if (typeof forwardedRef === 'function') forwardedRef(node);
    else if (forwardedRef) forwardedRef.current = node;
  }}>
    {children}
    {available && <span data-cell-copy="true"><Title content={label}><button type="button" className={`app-cell-copy ${status === 'error' ? 'text-danger' : 'text-primary'}`} aria-label={label} onClick={copy} onPointerDown={event => event.stopPropagation()}>{status === 'copied' ? <Check size={14} /> : status === 'error' ? <CircleAlert size={14} /> : <ClipboardCopy size={14} />}</button></Title><span className="sr-only" role="status">{status === 'copied' ? 'Dato copiado al portapapeles' : status === 'error' ? 'No se pudo copiar el dato' : ''}</span></span>}
  </td>;
});
export default CopyableTableCell;
