export function cellText(node) {
  function read(element) {
    if (element.nodeType === 3) return element.textContent || '';
    if (element.nodeType !== 1) return '';
    const tag = element.tagName.toLowerCase();
    if (element.hasAttribute('data-cell-copy') || element.hidden || element.getAttribute('aria-hidden') === 'true' || ['svg', 'script', 'style'].includes(tag)) return '';
    const style = element.ownerDocument?.defaultView?.getComputedStyle?.(element);
    if (style?.display === 'none' || style?.visibility === 'hidden') return '';
    const role = element.getAttribute('role');
    const choice = role === 'combobox' || element.getAttribute('aria-haspopup') === 'listbox';
    if ((tag === 'button' || role === 'button') && !choice) return '';
    if (tag === 'input') return ['checkbox', 'radio', 'password', 'file', 'hidden', 'button', 'submit'].includes(element.type) ? '' : element.value || '';
    if (tag === 'select') return Array.from(element.selectedOptions || []).map(option => option.textContent).join(', ');
    if (tag === 'textarea') return element.value || '';
    if (tag === 'br') return '\n';
    const text = Array.from(element.childNodes || []).map(read).join(style?.flexDirection === 'column' ? '\n' : '');
    return ['div', 'p', 'li', 'dd', 'dt'].includes(tag) ? '\n' + text + '\n' : text;
  }
  return read(node).replace(/[ \t]+\n/g, '\n').replace(/\n{2,}/g, '\n').trim();
}

export async function copyCellText(value, doc = document) {
  try {
    if (doc.defaultView?.navigator?.clipboard?.writeText) {
      await doc.defaultView.navigator.clipboard.writeText(value);
      return;
    }
  } catch { /* Fall back for browsers without clipboard permission. */ }
  const previous = doc.activeElement;
  const textarea = doc.createElement('textarea');
  textarea.value = value;
  textarea.setAttribute('readonly', '');
  textarea.style.cssText = 'position:fixed;opacity:0;pointer-events:none;';
  (previous?.closest?.('[role="dialog"]') || doc.body).appendChild(textarea);
  try {
    textarea.select();
    if (!doc.execCommand('copy')) throw new Error('No se pudo copiar.');
  } finally { textarea.remove(); previous?.focus?.({ preventScroll: true }); }
}
