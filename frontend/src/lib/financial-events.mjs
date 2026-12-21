export function subscribeFinancialChanges(windowTarget, documentTarget, refresh) {
  const visible = () => { if (documentTarget.visibilityState === 'visible') refresh(); };
  const stored = event => { if (event.key === 'atlasops:financial-change') refresh(); };
  windowTarget.addEventListener('financial-data-changed', refresh);
  windowTarget.addEventListener('focus', refresh);
  windowTarget.addEventListener('storage', stored);
  documentTarget.addEventListener('visibilitychange', visible);
  return () => {
    windowTarget.removeEventListener('financial-data-changed', refresh);
    windowTarget.removeEventListener('focus', refresh);
    windowTarget.removeEventListener('storage', stored);
    documentTarget.removeEventListener('visibilitychange', visible);
  };
}
