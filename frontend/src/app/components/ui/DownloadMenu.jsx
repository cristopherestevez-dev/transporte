"use client";

import { useEffect, useId, useRef, useState } from 'react';
import { Download, FileText, Table2 } from 'lucide-react';
import Button from './Button/button';

export default function DownloadMenu({ label, disabled, onSelect }) {
  const id = useId();
  const trigger = useRef(null);
  const panel = useRef(null);
  const [open, setOpen] = useState(false);

  function position() {
    if (!trigger.current || !panel.current) return;
    const rect = trigger.current.getBoundingClientRect();
    const width = Math.min(176, window.innerWidth - 24);
    const height = panel.current.getBoundingClientRect().height;
    panel.current.style.width = `${width}px`;
    panel.current.style.left = `${Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12))}px`;
    panel.current.style.top = `${Math.max(12, rect.bottom + height + 8 > window.innerHeight - 12 ? rect.top - height - 8 : rect.bottom + 8)}px`;
  }

  useEffect(() => {
    if (!open) return;
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    return () => {
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
    };
  }, [open]);

  useEffect(() => { if (disabled) panel.current?.hidePopover(); }, [disabled]);

  function select(format) {
    panel.current?.hidePopover();
    trigger.current?.focus({ preventScroll: true });
    onSelect(format);
  }

  return <>
    <Button native ref={trigger} type="button" popoverTarget={id} disabled={disabled}
      aria-label={`Descargar ${label}`} title="Descargar" aria-expanded={open}
      className="grid size-11 shrink-0 place-items-center rounded-lg text-primary hover:bg-primary/10 disabled:opacity-50">
      <Download size={20} aria-hidden="true" />
    </Button>
    <div ref={panel} id={id} popover="auto" role="dialog" aria-label={`Formato de descarga de ${label}`}
      onToggle={event => {
        const visible = event.newState === 'open';
        setOpen(visible);
        if (visible) {
          position();
          panel.current?.querySelector('button')?.focus({ preventScroll: true });
        }
      }}
      style={{ position: 'fixed', inset: 'auto', margin: 0, width: 176 }}
      className="z-50 rounded-xl border border-divider bg-content1 p-2 text-foreground shadow-xl">
      <Button native type="button" disabled={disabled} onClick={() => select('pdf')} className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm hover:bg-content2">
        <FileText size={18} aria-hidden="true" />Descargar PDF
      </Button>
      <Button native type="button" disabled={disabled} onClick={() => select('csv')} className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm hover:bg-content2">
        <Table2 size={18} aria-hidden="true" />Descargar CSV
      </Button>
    </div>
  </>;
}
