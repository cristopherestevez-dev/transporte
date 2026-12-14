"use client";
import Button from "@/app/components/ui/Button/button";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import AppSelect from '../AppSelect/AppSelect';
export function PageSizeSelect({ pageSize, onPageSizeChange, className = "mb-3" }) {
  return <div className={"flex justify-end " + className}><AppSelect ariaLabel="Mostrar resultados" value={String(pageSize)} options={[5, 15, 25].map(value => ({ value: String(value), label: `Mostrar ${value}` }))} onChange={value => onPageSizeChange(Number(value))} compact className="w-36" /></div>;
}
export function visiblePages(page, totalPages) {
  const count = Math.max(1, totalPages);
  const current = Math.min(count, Math.max(1, page));
  const start = Math.max(1, Math.min(current - 2, count - 4));
  return Array.from({ length: Math.min(5, count) }, (_, index) => start + index);
}

export default function Pagination({ page = 1, total = 0, totalPages = 0, onPageChange, loading = false, summary }) {
  const pages = Math.max(1, totalPages);
  const current = Math.min(pages, Math.max(1, page));
  const buttonClass = "flex h-8 min-w-8 items-center justify-center rounded-md border border-divider px-1 text-sm transition-colors hover:bg-content2 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-4 text-sm">
      <span className="text-default-500">{summary ?? `${total} resultados`}</span>
      <nav aria-label="Paginación de la tabla" aria-busy={loading} className="flex flex-wrap items-center gap-1">
        <Button native type="button" aria-label="Primera página" title="Primera página" disabled={loading || current === 1} onClick={() => onPageChange(1)} className={buttonClass}>
          <ChevronsLeft size={18} aria-hidden="true" />
        </Button>
        <Button native type="button" aria-label="Página anterior" title="Página anterior" disabled={loading || current === 1} onClick={() => onPageChange(current - 1)} className={buttonClass}>
          <ChevronLeft size={18} aria-hidden="true" />
        </Button>
        {visiblePages(current, pages).map(number => (
          <Button native type="button" key={number} aria-label={`Página ${number}`} aria-current={number === current ? "page" : undefined} disabled={loading || number === current} onClick={() => onPageChange(number)} className={`${buttonClass} ${number === current ? "border-primary bg-primary text-primary-foreground font-semibold disabled:opacity-100" : "bg-content1 text-foreground"}`}>
            {number}
          </Button>
        ))}
        <Button native type="button" aria-label="Página siguiente" title="Página siguiente" disabled={loading || current === pages} onClick={() => onPageChange(current + 1)} className={buttonClass}>
          <ChevronRight size={18} aria-hidden="true" />
        </Button>
        <Button native type="button" aria-label="Última página" title="Última página" disabled={loading || current === pages} onClick={() => onPageChange(pages)} className={buttonClass}>
          <ChevronsRight size={18} aria-hidden="true" />
        </Button>
        <span className="ml-2 text-default-500" aria-live="polite">Página {current} de {pages}</span>
      </nav>
    </div>
  );
}
