"use client";
import { useEffect, useState } from 'react';
import { subscribeFinancialChanges } from '@/lib/financial-events.mjs';

export default function useFinancialRevision() {
  const [revision, setRevision] = useState(0);
  useEffect(() => subscribeFinancialChanges(window, document, () => setRevision(value => value + 1)), []);
  return revision;
}
