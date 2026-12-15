"use client";
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { EllipsisVertical } from 'lucide-react';
import Button from './Button/button';

export default function RowActionsMenu({ children, label = 'Acciones del registro' }) {
  const id = useId(), trigger = useRef(null), panel = useRef(null);
  const [open, setOpen] = useState(false), [mounted, setMounted] = useState(false);
  const [coords, setCoords] = useState({ left: 0, top: 0, maxHeight: 480 });
  useEffect(() => { setMounted(true); }, []);
  useEffect(() => {
    if (!open) return;
    function position() {
      const rect = trigger.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(328, window.innerWidth - 24);
      const height = Math.min(panel.current?.scrollHeight || 360, window.innerHeight - 32);
      const below = rect.bottom + 6;
      setCoords({ left: Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12)), top: below + height > window.innerHeight - 12 ? Math.max(12, rect.top - height - 6) : below, maxHeight: window.innerHeight - 32 });
    }
    function outside(event) {
      if (trigger.current?.contains(event.target) || panel.current?.contains(event.target)) return;
      if (event.target.closest?.('[role="dialog"], [role="listbox"], [data-overlay-container]')) return;
      setOpen(false);
    }
    function keyboard(event) {
      if (event.key === 'Escape') { setOpen(false); trigger.current?.focus(); }
    }
    position();
    panel.current?.querySelector('button:not(:disabled), a[href]')?.focus({ preventScroll: true });
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', keyboard);
    window.addEventListener('resize', position); window.addEventListener('scroll', position, true);
    return () => {
      document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', keyboard);
      window.removeEventListener('resize', position); window.removeEventListener('scroll', position, true);
    };
  }, [open]);
  return <>
    <Button native ref={trigger} type="button" aria-label={label} title="Acciones" aria-haspopup="dialog" aria-expanded={open} aria-controls={id} onClick={() => setOpen(value => !value)} className="mx-auto grid size-10 place-items-center rounded-lg text-primary hover:bg-primary/10"><EllipsisVertical size={20} /></Button>
    {mounted && createPortal(<div ref={panel} id={id} role="dialog" aria-label={label} hidden={!open} onClick={event => {
      const button = event.target.closest?.('button, a');
      if (button && button.getAttribute('role') !== 'combobox' && button.getAttribute('aria-haspopup') !== 'listbox') setOpen(false);
    }} style={{ display: open ? undefined : 'none', position: 'fixed', left: coords.left, top: coords.top, width: 'min(328px, calc(100vw - 24px))', maxHeight: coords.maxHeight, overflowY: 'auto', zIndex: 60 }} className="rounded-xl border border-divider bg-content1 p-2 text-foreground shadow-xl space-y-1">{children}</div>, document.body)}
  </>;
}
