import test from 'node:test';
import assert from 'node:assert/strict';
import { cellText, copyCellText } from '../src/lib/cell-clipboard.mjs';
const text = value => ({ nodeType: 3, textContent: value });
const element = (tag, children = [], props = {}) => ({ nodeType: 1, tagName: tag.toUpperCase(), childNodes: children, hidden: false, ...props, hasAttribute(key) { return this.attributes?.[key] !== undefined; }, getAttribute(key) { return this.attributes?.[key] ?? null; } });

test('copies displayed IDs, accents, amounts and multiline details without action labels or its own feedback', () => {
  const cell = element('td', [element('a', [text('N123')]), text(' · '), text('José Moyano'), element('div', [text('ARS 1.250,50')]), element('div', [text('Primera línea'), element('br'), text('Segunda línea')]), element('button', [text('Editar')]), element('svg', [text('icon')]), element('span', [text('Copiado')], { attributes: { 'data-cell-copy': 'true' } })]);
  assert.equal(cellText(cell), 'N123 · José Moyano\nARS 1.250,50\nPrimera línea\nSegunda línea');
});

test('copies current input and select values while excluding passwords, checkboxes, hidden values and buttons', () => {
  const cell = element('td', [element('select', [], { selectedOptions: [{ textContent: 'Cobrado' }] }), text(' '), element('input', [], { type: 'number', value: '0' }), element('input', [], { type: 'password', value: 'secret' }), element('input', [], { type: 'checkbox', value: 'on' }), element('span', [text('hidden')], { hidden: true }), element('button', [text('Pagado')], { attributes: { role: 'combobox' } })]);
  assert.equal(cellText(cell), 'Cobrado 0Pagado');
  assert.equal(cellText(element('td', [element('button', [text('Eliminar')])])), '');
});

test('writes to the browser clipboard and uses the selection fallback when clipboard permission is rejected', async () => {
  let copied, selected = false, removed = false, focused = false;
  const doc = { defaultView: { navigator: { clipboard: { writeText: async value => { copied = value; } } } } };
  await copyCellText('José\nN123', doc);
  assert.equal(copied, 'José\nN123');
  doc.defaultView.navigator.clipboard.writeText = async () => { throw new Error('Denied'); };
  doc.activeElement = { focus: () => { focused = true; } };
  doc.body = { appendChild: node => { copied = node.value; } };
  doc.createElement = () => ({ setAttribute() {}, style: {}, select: () => { selected = true; }, remove: () => { removed = true; } });
  doc.execCommand = command => command === 'copy';
  await copyCellText('0', doc);
  assert.equal(copied, '0');
  assert.ok(selected && removed && focused);
});
