"use client";

import { createContext, useContext, useEffect, useState } from 'react';
import Link from 'next/link';
import api from '@/services/api';
import { companyProfileHref } from '@/lib/company-profile-links.mjs';

const CatalogContext = createContext(null);

export function CompanyProfileLinksProvider({ children }) {
  const inherited = useContext(CatalogContext);
  const [catalogs, setCatalogs] = useState({ emitida: [], recibida: [] });
  useEffect(() => {
    if (inherited) return;
    let active = true;
    Promise.allSettled([api.getProveedores(), api.getFleteros()]).then(results => {
      if (active) setCatalogs({ emitida: results[0].status === 'fulfilled' ? results[0].value || [] : [], recibida: results[1].status === 'fulfilled' ? results[1].value || [] : [] });
    });
    return () => { active = false; };
  }, [!!inherited]);
  return <CatalogContext.Provider value={inherited || catalogs}>{children}</CatalogContext.Provider>;
}

export default function CompanyProfileLink({ invoice, direction }) {
  const catalogs = useContext(CatalogContext);
  const href = companyProfileHref(invoice, catalogs?.[direction] || [], direction);
  if (!href) return <span>{invoice.razon_social}</span>;
  return <Link href={href} className="font-medium text-primary underline decoration-primary/30 underline-offset-4 hover:text-secondary hover:decoration-secondary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-secondary rounded-sm">{invoice.razon_social}</Link>;
}
