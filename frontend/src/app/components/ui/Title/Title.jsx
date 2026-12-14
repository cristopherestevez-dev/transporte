"use client";

import { cloneElement, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export default function Title({ content, children, placement = 'top' }) {
  const id = useId();
  const anchor = useRef(null);
  const tooltip = useRef(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState(null);

  function show(event) {
    if (!content || event.pointerType === 'touch') return;
    if (open && anchor.current === event.currentTarget) return;
    anchor.current = event.currentTarget;
    setPosition(null);
    setOpen(true);
  }
  function hide() { setOpen(false); }

  useLayoutEffect(() => {
    if (!open || !anchor.current || !tooltip.current) return;
    const rect = anchor.current.getBoundingClientRect();
    const size = tooltip.current.getBoundingClientRect();
    const right = placement === 'right' && rect.right + size.width + 20 <= window.innerWidth;
    const below = rect.top < size.height + 20;
    setPosition({
      left: Math.max(8, Math.min(right ? rect.right + 10 : rect.left + (rect.width - size.width) / 2, window.innerWidth - size.width - 8)),
      top: Math.max(8, Math.min(right ? rect.top + (rect.height - size.height) / 2 : below ? rect.bottom + 10 : rect.top - size.height - 10, window.innerHeight - size.height - 8)),
      side: right ? 'right' : below ? 'bottom' : 'top',
    });
  }, [open, content, placement]);

  useEffect(() => {
    if (!open) return;
    const escape = event => { if (event.key === 'Escape') hide(); };
    window.addEventListener('keydown', escape);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    return () => {
      window.removeEventListener('keydown', escape);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
    };
  }, [open]);

  const original = children.props;
  const chain = (handler, action) => event => { original[handler]?.(event); if (!event.defaultPrevented) action(event); };
  const trigger = cloneElement(children, {
    title: undefined,
    'aria-describedby': open && content ? [original['aria-describedby'], id].filter(Boolean).join(' ') : original['aria-describedby'],
    onPointerEnter: chain('onPointerEnter', show),
    onPointerLeave: chain('onPointerLeave', hide),
    onFocus: chain('onFocus', show),
    onBlur: chain('onBlur', hide),
    onClick: chain('onClick', hide),
  });

  return <>{trigger}{open && content && createPortal(
    <span ref={tooltip} id={id} role="tooltip"
      style={{ left: position?.left ?? 0, top: position?.top ?? 0, visibility: position ? 'visible' : 'hidden' }}
      className="pointer-events-none fixed z-[10000] max-w-[min(20rem,calc(100vw-1rem))] whitespace-normal break-words rounded-lg border border-white/10 bg-brand-navy px-3 py-2 text-xs font-medium text-white shadow-lg">
      <span aria-hidden="true" className={`absolute size-2 rotate-45 bg-brand-navy ${position?.side === 'right' ? '-left-1 top-1/2 -translate-y-1/2 border-b border-l border-white/10' : position?.side === 'bottom' ? '-top-1 left-1/2 -translate-x-1/2 border-l border-t border-white/10' : '-bottom-1 left-1/2 -translate-x-1/2 border-b border-r border-white/10'}`} />
      {content}
    </span>, anchor.current?.closest('dialog, [popover]') || document.body
  )}</>;
}
